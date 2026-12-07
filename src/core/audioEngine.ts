import { FastFT, findWaveformSyncPos } from './fft';
import { AudioInputMode } from './settings';

export interface AudioFrameData {
  /** Time-domain waveform synced starting from trigger pos (length = analyzeSamples) */
  waveform: Float32Array;
  /** Single-sided FFT magnitudes scaled to 0..32768 (length = analyzeSamples / 2) */
  magnitudes: Float32Array;
  sampleRate: number;
  analyzeSamples: number;
  cwDetected: boolean;
}

const WORKLET_CODE = `
class LakeyDisturbProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'enabled', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'baseFreq', defaultValue: 1000, minValue: 100, maxValue: 4000 },
      { name: 'scale', defaultValue: 0.25, minValue: 0, maxValue: 1 }
    ];
  }

  constructor() {
    super();
    this.f = 500;
    this.ft = 500;
    this.df = 0.001;
    this.w = 0;
    this.nc = 0;
    this.bNC = true;
    this.timeAxis = 0;
  }

  process(inputs, outputs, parameters) {
    const output = outputs[0];
    if (!output || !output[0]) return true;
    const ch = output[0];
    const enabled = parameters.enabled[0] > 0.5;
    if (!enabled) {
      ch.fill(0);
      return true;
    }

    const baseFreq = parameters.baseFreq[0];
    const noiseScale = parameters.scale[0] * 0.25;
    const dw = (2 * Math.PI) / sampleRate;
    const pi2 = 2 * Math.PI;
    const step = 0.001;

    for (let i = 0; i < ch.length; i++) {
      this.timeAxis++;
      const rnd = Math.floor(Math.random() * 32768);

      // Wandering heterodyne QRM tone (exact port of CSinSound::FillNoises)
      this.f += this.df;
      if (this.f >= this.ft && this.df > 0) {
        this.f = this.ft;
        this.ft = (rnd % Math.max(100, Math.floor(baseFreq))) * 2;
        if (this.ft < this.f) this.df = -step;
      } else if (this.f <= this.ft && this.df < 0) {
        this.f = this.ft;
        this.ft = (rnd % Math.max(100, Math.floor(baseFreq))) * 2;
        if (this.ft > this.f) this.df = step;
      }

      // White noise component
      let v = ((Math.random() * 2 - 1) * noiseScale * 0.5);

      // Drifting carrier component
      this.w += dw * this.f;
      if (this.w > pi2) this.w -= pi2;
      const t = (baseFreq * 1.5 - Math.abs(this.f - baseFreq * 0.5)) / (baseFreq * 1.5);
      v += Math.sin(this.w) * noiseScale * t * t * t;

      // Intermittent 50Hz AC hum bursts
      if (this.bNC) {
        if (--this.nc <= 0) {
          this.bNC = false;
          this.nc = rnd * 25;
        }
        const hum = Math.sin(dw * 50 * this.timeAxis) * 0.3;
        v += Math.abs(hum) > noiseScale * 0.5 ? Math.sign(hum) * noiseScale * 0.5 : hum;
      } else {
        if (--this.nc <= 0) {
          this.bNC = true;
          this.nc = rnd * 20;
        }
      }

      ch[i] = Math.max(-1, Math.min(1, v));
    }
    return true;
  }
}

class LakeyCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufSize = 512;
    this.buf = new Float32Array(this.bufSize);
    this.pos = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const ch = input[0];
    for (let i = 0; i < ch.length; i++) {
      this.buf[this.pos++] = ch[i];
      if (this.pos >= this.bufSize) {
        const copy = this.buf.slice();
        this.port.postMessage(copy, [copy.buffer]);
        this.pos = 0;
      }
    }
    return true;
  }
}

registerProcessor('lakey-disturb-processor', LakeyDisturbProcessor);
registerProcessor('lakey-capture-processor', LakeyCaptureProcessor);
`;

function dbToLinear(db: number): number {
  if (db <= -79.9) return 0;
  return Math.pow(10, db / 20);
}

export class LakeyAudioEngine {
  private ctx: AudioContext | null = null;
  private cwOsc: OscillatorNode | null = null;
  private cwEnvGain: GainNode | null = null;
  private cwVolGain: GainNode | null = null;

  private nwOsc: OscillatorNode | null = null;
  private nwEnvGain: GainNode | null = null;

  private disturbNode: AudioWorkletNode | AudioBufferSourceNode | null = null;
  private disturbVolGain: GainNode | null = null;

  private masterBus: GainNode | null = null;
  private loopbackGain: GainNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private captureNode: AudioWorkletNode | ScriptProcessorNode | null = null;
  private silentSink: GainNode | null = null;

  private initialized = false;
  private initPromise: Promise<void> | null = null;

  // Parameters
  private beepFreq = 1000;
  private beepVol = 0.25;
  private sendVolDb = -6;
  private noiseVolDb = -12;
  private disturbOn = false;
  private cwDownState = false;
  private nwDownState = false;
  private inputMode: AudioInputMode = 'loopback';

  // FFT / Receive analyzer state
  private analyzeSamples = 512;
  private recvFreqStart = 850;
  private recvFreqEnd = 1250;
  private recvThreshold = 0.3;
  private fft: FastFT;
  private pcmHistory: Float32Array;
  private pcmWritePos = 0;
  private magBuf: Float32Array;
  private syncedWaveBuf: Float32Array;

  private onFrameCallback: ((frame: AudioFrameData) => void) | null = null;
  private onMicErrorCallback: ((err: string) => void) | null = null;

  constructor(analyzeSamples = 512) {
    this.analyzeSamples = analyzeSamples;
    this.fft = new FastFT(analyzeSamples);
    this.pcmHistory = new Float32Array(this.fft.size * 2);
    this.pcmWritePos = this.fft.size;
    this.magBuf = new Float32Array(this.fft.size >> 1);
    this.syncedWaveBuf = new Float32Array(this.fft.size);
  }

  public setOnFrame(cb: (frame: AudioFrameData) => void): void {
    this.onFrameCallback = cb;
  }

  public setOnMicError(cb: (err: string) => void): void {
    this.onMicErrorCallback = cb;
  }

  public getSampleRate(): number {
    return this.ctx?.sampleRate || 44100;
  }

  public async ensureStarted(): Promise<void> {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }
    if (!this.initPromise) {
      this.initPromise = this.initInternal().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
  }

  private async initInternal(): Promise<void> {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx({ latencyHint: 'interactive' });
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Will resume on next user gesture
      }
    }

    this.masterBus = this.ctx.createGain();
    this.masterBus.gain.value = 1.0;
    this.masterBus.connect(this.ctx.destination);

    // Loopback monitor tap (boosts 3x so default 0.25 beepVol fills oscilloscope & crosses 0.30 threshold nicely)
    this.loopbackGain = this.ctx.createGain();
    this.loopbackGain.gain.value = 3.0;
    this.masterBus.connect(this.loopbackGain);

    // Local CW oscillator
    this.cwOsc = this.ctx.createOscillator();
    this.cwOsc.type = 'sine';
    this.cwOsc.frequency.value = this.beepFreq;

    this.cwEnvGain = this.ctx.createGain();
    this.cwEnvGain.gain.value = 0;

    this.cwVolGain = this.ctx.createGain();
    this.cwVolGain.gain.value = this.beepVol * dbToLinear(this.sendVolDb);

    this.cwOsc.connect(this.cwEnvGain);
    this.cwEnvGain.connect(this.cwVolGain);
    this.cwVolGain.connect(this.masterBus);
    this.cwOsc.start();

    // Network incoming CW oscillator (slight 30Hz offset optional? No, Lakey plays same m_pSound tone!)
    this.nwOsc = this.ctx.createOscillator();
    this.nwOsc.type = 'sine';
    this.nwOsc.frequency.value = this.beepFreq;

    this.nwEnvGain = this.ctx.createGain();
    this.nwEnvGain.gain.value = 0;

    this.nwOsc.connect(this.nwEnvGain);
    this.nwEnvGain.connect(this.cwVolGain);
    this.nwOsc.start();

    // Disturb gain
    this.disturbVolGain = this.ctx.createGain();
    this.disturbVolGain.gain.value = dbToLinear(this.noiseVolDb);
    this.disturbVolGain.connect(this.masterBus);

    // Load AudioWorklet module for Disturb DSP + lossless PCM Capture
    let workletLoaded = false;
    if (this.ctx.audioWorklet) {
      try {
        const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        await this.ctx.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        workletLoaded = true;
      } catch {
        workletLoaded = false;
      }
    }

    if (workletLoaded) {
      const disturbWorklet = new AudioWorkletNode(this.ctx, 'lakey-disturb-processor');
      disturbWorklet.connect(this.disturbVolGain);
      this.disturbNode = disturbWorklet;
      this.syncDisturbParams();

      const captureWorklet = new AudioWorkletNode(this.ctx, 'lakey-capture-processor');
      // Connect through zero-gain sink so browser keeps pulling audio worklet frames
      this.silentSink = this.ctx.createGain();
      this.silentSink.gain.value = 0;
      captureWorklet.connect(this.silentSink);
      this.silentSink.connect(this.ctx.destination);
      captureWorklet.port.onmessage = (e: MessageEvent<Float32Array>) => {
        this.ingestPcmChunk(e.data);
      };
      this.captureNode = captureWorklet;
    } else {
      // Fallback procedural disturb buffer + lossless ScriptProcessor capture
      this.setupFallbackNoiseAndCapture();
    }

    this.initialized = true;
    await this.applyInputMode(this.inputMode);

    if (this.cwDownState) this.setCwDown(true);
    if (this.nwDownState) this.setNetworkCwDown(true);
  }

  private setupFallbackNoiseAndCapture(): void {
    if (!this.ctx || !this.disturbVolGain) return;
    const sr = this.ctx.sampleRate;
    const len = sr * 8;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let f = this.beepFreq * 0.5;
    let ft = f;
    let df = 0.001;
    let w = 0;
    const dw = (2 * Math.PI) / sr;
    for (let i = 0; i < len; i++) {
      const rnd = Math.floor(Math.random() * 32768);
      f += df;
      if ((f >= ft && df > 0) || (f <= ft && df < 0)) {
        f = ft;
        ft = (rnd % Math.max(100, Math.floor(this.beepFreq))) * 2;
        df = ft < f ? -0.001 : 0.001;
      }
      w += dw * f;
      const t = (this.beepFreq * 1.5 - Math.abs(f - this.beepFreq * 0.5)) / (this.beepFreq * 1.5);
      data[i] = (Math.random() * 2 - 1) * 0.05 + Math.sin(w) * 0.08 * t * t * t;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.disturbVolGain);
    src.start();
    this.disturbNode = src;
    this.disturbVolGain.gain.value = this.disturbOn ? dbToLinear(this.noiseVolDb) : 0;

    // Lossless fallback capture using ScriptProcessorNode (connected through silent sink)
    if (typeof this.ctx.createScriptProcessor === 'function') {
      const sp = this.ctx.createScriptProcessor(512, 1, 1);
      sp.onaudioprocess = (ev) => {
        const input = ev.inputBuffer.getChannelData(0);
        this.ingestPcmChunk(input);
      };
      this.silentSink = this.ctx.createGain();
      this.silentSink.gain.value = 0;
      sp.connect(this.silentSink);
      this.silentSink.connect(this.ctx.destination);
      this.captureNode = sp;
    }
  }

  private ingestPcmChunk(chunk: Float32Array): void {
    const n = this.fft.size;
    const hist = this.pcmHistory;

    for (let i = 0; i < chunk.length; i++) {
      hist[this.pcmWritePos++] = chunk[i];
      if (this.pcmWritePos >= n * 2) {
        // Process only the newly arrived n-sample frame [n..2n) once;
        // [0..n) is retained as lookback for waveform trigger synchronization.
        this.processFftFrame(n);
        hist.copyWithin(0, n, n * 2);
        this.pcmWritePos = n;
      }
    }
  }

  private processFftFrame(offset: number): void {
    const n = this.fft.size;
    const half = n >> 1;
    const sr = this.getSampleRate();

    this.fft.computeMagnitudes(this.pcmHistory, offset, this.magBuf);

    // Exact CW band energy detection matching CLaWaveCapture::OnEncodeFilter
    const thresh16 = 32768 * this.recvThreshold;
    let cwDetected = false;
    const binHz = sr / n;
    const startBin = Math.max(1, Math.floor(this.recvFreqStart / binHz));
    const endBin = Math.min(half - 1, Math.ceil(this.recvFreqEnd / binHz));

    for (let k = startBin; k <= endBin; k++) {
      if (this.magBuf[k] >= thresh16) {
        cwDetected = true;
        break;
      }
    }

    // Trigger-synced waveform slice for clean oscilloscope trace
    const syncStart = findWaveformSyncPos(this.pcmHistory, n);
    for (let i = 0; i < n; i++) {
      this.syncedWaveBuf[i] = this.pcmHistory[syncStart + i] ?? 0;
    }

    if (this.onFrameCallback) {
      this.onFrameCallback({
        waveform: this.syncedWaveBuf,
        magnitudes: this.magBuf,
        sampleRate: sr,
        analyzeSamples: n,
        cwDetected,
      });
    }
  }

  public setCwDown(down: boolean): void {
    this.cwDownState = down;
    if (!this.ctx || !this.cwEnvGain) {
      if (down) {
        void this.ensureStarted();
      }
      return;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    const target = down ? 1.0 : 0.0;
    this.cwEnvGain.gain.cancelScheduledValues(now);
    this.cwEnvGain.gain.setValueAtTime(this.cwEnvGain.gain.value, now);
    this.cwEnvGain.gain.linearRampToValueAtTime(target, now + 0.0035);
  }

  public setNetworkCwDown(down: boolean): void {
    this.nwDownState = down;
    if (!this.ctx || !this.nwEnvGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    const target = down ? 1.0 : 0.0;
    this.nwEnvGain.gain.cancelScheduledValues(now);
    this.nwEnvGain.gain.setValueAtTime(this.nwEnvGain.gain.value, now);
    this.nwEnvGain.gain.linearRampToValueAtTime(target, now + 0.0035);
  }

  public setFrequency(hz: number): void {
    this.beepFreq = Math.max(100, Math.min(4000, hz));
    if (this.ctx && this.cwOsc && this.nwOsc) {
      const now = this.ctx.currentTime;
      this.cwOsc.frequency.setValueAtTime(this.beepFreq, now);
      this.nwOsc.frequency.setValueAtTime(this.beepFreq, now);
    }
    this.syncDisturbParams();
  }

  public setBaseScale(vol01: number): void {
    this.beepVol = Math.max(0, Math.min(1, vol01));
    this.syncSendVol();
    this.syncDisturbParams();
  }

  public setSendVolDb(db: number): void {
    this.sendVolDb = Math.max(-80, Math.min(0, db));
    this.syncSendVol();
  }

  public setNoiseVolDb(db: number): void {
    this.noiseVolDb = Math.max(-80, Math.min(0, db));
    if (this.ctx && this.disturbVolGain) {
      const lin = this.disturbOn || this.disturbNode instanceof AudioWorkletNode ? dbToLinear(this.noiseVolDb) : 0;
      this.disturbVolGain.gain.setTargetAtTime(lin, this.ctx.currentTime, 0.015);
    }
  }

  public setDisturbOn(on: boolean): void {
    this.disturbOn = on;
    if (on && !this.initialized) {
      void this.ensureStarted();
    }
    this.syncDisturbParams();
  }

  public setReceiveParams(analyzeSamples: number, freqStart: number, freqEnd: number, threshold: number): void {
    const lo = Math.max(50, Math.min(12000, Math.min(freqStart, freqEnd)));
    const hi = Math.max(lo + 50, Math.min(12050, Math.max(freqStart, freqEnd)));
    this.recvFreqStart = lo;
    this.recvFreqEnd = hi;
    this.recvThreshold = Math.max(0.01, Math.min(1, threshold));

    if (analyzeSamples !== this.analyzeSamples) {
      this.analyzeSamples = analyzeSamples;
      this.fft = new FastFT(analyzeSamples);
      this.pcmHistory = new Float32Array(this.fft.size * 2);
      this.pcmWritePos = this.fft.size;
      this.magBuf = new Float32Array(this.fft.size >> 1);
      this.syncedWaveBuf = new Float32Array(this.fft.size);
    }
  }

  public async setInputMode(mode: AudioInputMode): Promise<boolean> {
    this.inputMode = mode;
    if (!this.initialized) {
      await this.ensureStarted();
      return this.inputMode === mode;
    }
    return this.applyInputMode(mode);
  }

  private async applyInputMode(mode: AudioInputMode): Promise<boolean> {
    const sink = this.captureNode;
    if (!this.ctx || !sink || !this.loopbackGain) return false;

    // Disconnect previous sources
    try {
      this.loopbackGain.disconnect(sink);
    } catch {
      // not connected
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect(sink);
      } catch {
        // not connected
      }
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }

    if (mode === 'mic') {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Browser does not support microphone capture (requires HTTPS or localhost)');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: 1,
          },
        });
        this.micStream = stream;
        this.micSource = this.ctx.createMediaStreamSource(stream);
        this.micSource.connect(sink);
        this.inputMode = 'mic';
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.onMicErrorCallback?.(msg);
        // Fall back safely to loopback
        this.loopbackGain.connect(sink);
        this.inputMode = 'loopback';
        return false;
      }
    } else {
      this.loopbackGain.connect(sink);
      this.inputMode = 'loopback';
      return true;
    }
  }

  private syncSendVol(): void {
    if (this.ctx && this.cwVolGain) {
      const target = this.beepVol * dbToLinear(this.sendVolDb);
      this.cwVolGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  private syncDisturbParams(): void {
    if (!this.ctx || !this.disturbNode) return;
    if (this.disturbNode instanceof AudioWorkletNode) {
      const now = this.ctx.currentTime;
      const pEnabled = this.disturbNode.parameters.get('enabled');
      const pFreq = this.disturbNode.parameters.get('baseFreq');
      const pScale = this.disturbNode.parameters.get('scale');
      pEnabled?.setValueAtTime(this.disturbOn ? 1 : 0, now);
      pFreq?.setValueAtTime(this.beepFreq, now);
      pScale?.setValueAtTime(Math.max(0.15, this.beepVol), now);
      if (this.disturbVolGain) {
        this.disturbVolGain.gain.setTargetAtTime(dbToLinear(this.noiseVolDb), now, 0.015);
      }
    } else if (this.disturbVolGain) {
      this.disturbVolGain.gain.setTargetAtTime(
        this.disturbOn ? dbToLinear(this.noiseVolDb) : 0,
        this.ctx.currentTime,
        0.015
      );
    }
  }

  public dispose(): void {
    if (this.captureNode) {
      try {
        this.captureNode.disconnect();
      } catch {
        // ignore
      }
      this.captureNode = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.silentSink = null;
    this.initialized = false;
    this.initPromise = null;
  }
}
