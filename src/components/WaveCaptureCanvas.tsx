import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AudioFrameData } from '../core/audioEngine';

export interface WaveCaptureHandle {
  pushFrame: (frame: AudioFrameData) => void;
  toggleFreeze: () => boolean;
  isFrozen: () => boolean;
  cycleWaveGain: () => void;
  cycleSpectrumMode: () => void;
}

interface WaveCaptureCanvasProps {
  recvFreqStart: number;
  recvFreqEnd: number;
  recvThreshold: number;
  freezeLabel?: string;
}

const WAVE_INVISIBLE = 0;
const WAVE_ORIGINAL = 1;
const WAVE_GAIN_X32 = 6;

const DCT_INVISIBLE = 0;
const DCT_LOG10_FLOAT = 1;
const DCT_LOG10 = 2;
const DCT_LINEAR_FLOAT = 3;
const DCT_LINEAR = 4;

const LOG_SAMPLE_RANGE = Math.log10(32768);
const RULER_H = 18;
const RULER_V = 30;
const GRIDS_V = 8;
const DB_MAX = 80;

export const WaveCaptureCanvas = React.forwardRef<WaveCaptureHandle, WaveCaptureCanvasProps>(
  ({ recvFreqStart, recvFreqEnd, recvThreshold, freezeLabel }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const sizeRef = useRef<{ w: number; h: number }>({ w: 600, h: 210 });
    const freqRulerRef = useRef<Float32Array>(new Float32Array(600));

    const waveStateRef = useRef<number>(WAVE_ORIGINAL);
    const dctStateRef = useRef<number>(DCT_LOG10_FLOAT);
    const frozenRef = useRef<boolean>(false);
    const [isFrozenUi, setIsFrozenUi] = useState(false);

    const floatLineRef = useRef<Float32Array>(new Float32Array(2048));
    const floatClearRef = useRef<Int32Array>(new Int32Array(2048));

    const lastFrameRef = useRef<AudioFrameData | null>(null);
    const propsRef = useRef({ recvFreqStart, recvFreqEnd, recvThreshold });
    propsRef.current = { recvFreqStart, recvFreqEnd, recvThreshold };

    const rebuildRuler = (paintW: number) => {
      const safeW = Math.max(10, paintW);
      const ruler = new Float32Array(safeW);
      const totalLog = Math.log10(16000) - 2;
      for (let i = 0; i < safeW; i++) {
        ruler[i] = Math.pow(10, 2 + (i * totalLog) / safeW);
      }
      freqRulerRef.current = ruler;
    };

    const renderFrame = (frame: AudioFrameData | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { w, h } = sizeRef.current;
      if (w < 40 || h < 40) return;

      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const paintW = Math.max(20, w - RULER_V);
      const paintH = Math.max(20, h - RULER_H);
      if (freqRulerRef.current.length !== paintW) {
        rebuildRuler(paintW);
      }

      const waveState = waveStateRef.current;
      const dctState = dctStateRef.current;
      const totalLog = Math.log10(16000) - 2;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep instrument screen background
      ctx.fillStyle = '#070b10';
      ctx.fillRect(0, 0, w, h);

      // Horizontal dashed grid
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      for (let i = 1; i < GRIDS_V; i++) {
        const y = Math.round((i * paintH) / GRIDS_V) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(paintW, y);
        ctx.stroke();
      }
      ctx.restore();

      // Receive CW passband highlight
      const { recvFreqStart: fStart, recvFreqEnd: fEnd } = propsRef.current;
      const freqToX = (hz: number) => {
        if (hz <= 100) return 0;
        if (hz >= 16000) return paintW;
        return ((Math.log10(hz) - 2) / totalLog) * paintW;
      };
      const xStart = freqToX(fStart);
      const xEnd = freqToX(fEnd);
      if (xEnd > xStart) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
        ctx.fillRect(xStart, 0, xEnd - xStart, paintH);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(xStart) + 0.5, 0);
        ctx.lineTo(Math.round(xStart) + 0.5, paintH);
        ctx.moveTo(Math.round(xEnd) + 0.5, 0);
        ctx.lineTo(Math.round(xEnd) + 0.5, paintH);
        ctx.stroke();
        ctx.fillStyle = '#10b981';
        ctx.fillRect(xStart, paintH - 2, xEnd - xStart, 2);
      }

      // Draw FFT Spectrum + Peak Hold
      if (frame && dctState !== DCT_INVISIBLE) {
        const mags = frame.magnitudes;
        const binHz = frame.sampleRate / frame.analyzeSamples;
        const ruler = freqRulerRef.current;
        const floatLine = floatLineRef.current;
        const floatClear = floatClearRef.current;

        let l = 1;
        for (let i = 1; i < mags.length; i++) {
          const nFreq = i * binHz;
          while (l < paintW && ruler[l] < nFreq) {
            l++;
          }
          if (l >= paintW) break;

          const mag = Math.abs(mags[i]);
          let v = 0;
          if (dctState === DCT_LINEAR || dctState === DCT_LINEAR_FLOAT) {
            v = Math.floor((mag * paintH) / 32768);
          } else if (mag > 1) {
            const db = Math.log10(mag);
            if (db > LOG_SAMPLE_RANGE - 4) {
              v = Math.floor(((db - (LOG_SAMPLE_RANGE - 4)) * paintH) / 4);
            }
          }
          if (v > paintH) v = paintH;

          if (v > 0) {
            ctx.strokeStyle = 'rgba(148, 197, 255, 0.72)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(l + 0.5, paintH);
            ctx.lineTo(l + 0.5, paintH - v);
            ctx.stroke();
          }

          if (dctState === DCT_LINEAR_FLOAT || dctState === DCT_LOG10_FLOAT) {
            const fd = Math.floor(0.005 * floatClear[i] * floatClear[i] * floatClear[i]);
            if (floatLine[i] - fd < v) {
              floatLine[i] = v;
              floatClear[i] = 0;
            } else if (floatLine[i] - fd > 1) {
              const py = paintH - (floatLine[i] - fd);
              ctx.fillStyle = '#f8fafc';
              ctx.fillRect(l, py, 2, 2);
              floatClear[i]++;
            }
          }
        }
      }

      // Draw Time-Domain Waveform
      if (waveState !== WAVE_INVISIBLE) {
        const midY = paintH / 2;
        const halfH = paintH / 2 - 4;
        ctx.strokeStyle = '#22f56b';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        if (frame) {
          const wave = frame.waveform;
          const gainShift = 1 << (waveState - WAVE_ORIGINAL);
          const len = wave.length;
          for (let i = 0; i < len; i++) {
            const s = Math.max(-1, Math.min(1, wave[i] * gainShift));
            const x = (paintW * i) / len;
            const y = midY - s * halfH;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        } else {
          ctx.moveTo(0, Math.round(midY) + 0.5);
          ctx.lineTo(paintW, Math.round(midY) + 0.5);
        }
        ctx.stroke();
      }

      // Bottom Horizontal Frequency Ruler (100Hz .. 16kHz)
      ctx.fillStyle = '#0b121b';
      ctx.fillRect(0, paintH, w, RULER_H);
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, paintH + 0.5);
      ctx.lineTo(paintW, paintH + 0.5);
      ctx.stroke();

      ctx.fillStyle = '#34d399';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const d = paintW / totalLog;
      for (let i = 0; i < totalLog; i++) {
        const x = Math.floor(d * i);
        const hz = Math.pow(10, i + 2);
        const label = i === 0 ? `${Math.round(hz)}Hz` : i + 2 < 3 ? `${Math.round(hz)}` : `${Math.round(hz / 1000)}k`;
        ctx.fillText(label, x + 3, paintH + RULER_H / 2 + 1);
        ctx.beginPath();
        ctx.moveTo(x + 0.5, paintH + 1);
        ctx.lineTo(x + 0.5, h);
        ctx.stroke();

        if (i < 4) {
          for (let j = 2; j < 6; j++) {
            const sx = Math.floor(d * (i + Math.log10(j)));
            if (sx >= paintW - 10) break;
            ctx.fillText(String(j), sx + 2, paintH + RULER_H / 2 + 1);
            ctx.beginPath();
            ctx.moveTo(sx + 0.5, paintH + 1);
            ctx.lineTo(sx + 0.5, h - 3);
            ctx.stroke();
          }
        }
      }

      // Right Vertical Ruler (dB or %)
      ctx.fillStyle = '#0b121b';
      ctx.fillRect(paintW, 0, RULER_V, paintH + RULER_H);
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.45)';
      ctx.beginPath();
      ctx.moveTo(paintW + 0.5, 0);
      ctx.lineTo(paintW + 0.5, paintH);
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const vCenter = paintW + RULER_V / 2;
      if (dctState === DCT_LOG10_FLOAT || dctState === DCT_LOG10 || dctState === DCT_INVISIBLE) {
        ctx.fillText('dB', vCenter, 4);
        for (let i = 1; i <= GRIDS_V; i++) {
          const y = Math.floor((i * paintH) / GRIDS_V) - 5;
          const dbVal = -Math.round((i * DB_MAX) / GRIDS_V);
          ctx.fillText(String(dbVal), vCenter, Math.min(y, paintH - 11));
        }
      } else {
        ctx.fillText('%', vCenter, 4);
        for (let i = 2; i <= GRIDS_V; i += 2) {
          const y = Math.floor((i * paintH) / GRIDS_V) - 5;
          const pctVal = 100 - Math.round((i * 100) / GRIDS_V);
          ctx.fillText(String(pctVal), vCenter, Math.min(y, paintH - 11));
        }
      }

      // Top-left status overlay (matching Lakey W / ~~~ / LOG / LINEAR)
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const enabled = '#22f56b';
      const disabled = '#64748b';
      const sy = 6;

      ctx.fillStyle = waveState === WAVE_INVISIBLE ? disabled : enabled;
      const waveTxt =
        waveState === WAVE_INVISIBLE || waveState === WAVE_ORIGINAL
          ? 'W'
          : `W +${6 * (waveState - WAVE_ORIGINAL)}dB`;
      ctx.fillText(waveTxt, 8, sy);

      ctx.fillStyle =
        dctState === DCT_LOG10_FLOAT || dctState === DCT_LINEAR_FLOAT ? enabled : disabled;
      ctx.fillText('~~~', 82, sy);

      ctx.fillStyle = dctState === DCT_LOG10_FLOAT || dctState === DCT_LOG10 ? enabled : disabled;
      ctx.fillText('LOG', 114, sy);

      ctx.fillStyle =
        dctState === DCT_LINEAR_FLOAT || dctState === DCT_LINEAR ? enabled : disabled;
      ctx.fillText('LINEAR', 148, sy);

      ctx.restore();
    };

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const updateSize = () => {
        const rect = el.getBoundingClientRect();
        const w = Math.max(200, Math.floor(rect.width));
        const h = Math.max(120, Math.floor(rect.height));
        if (w !== sizeRef.current.w || h !== sizeRef.current.h) {
          sizeRef.current = { w, h };
          rebuildRuler(w - RULER_V);
          renderFrame(lastFrameRef.current);
        }
      };
      updateSize();
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      renderFrame(lastFrameRef.current);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recvFreqStart, recvFreqEnd, recvThreshold]);

    const cycleWaveGain = () => {
      waveStateRef.current =
        waveStateRef.current + 1 > WAVE_GAIN_X32 ? WAVE_INVISIBLE : waveStateRef.current + 1;
      renderFrame(lastFrameRef.current);
    };

    const cycleSpectrumMode = () => {
      dctStateRef.current =
        dctStateRef.current + 1 > DCT_LINEAR ? DCT_INVISIBLE : dctStateRef.current + 1;
      renderFrame(lastFrameRef.current);
    };

    useImperativeHandle(ref, () => ({
      pushFrame(frame: AudioFrameData) {
        lastFrameRef.current = frame;
        if (!frozenRef.current) {
          renderFrame(frame);
        }
      },
      toggleFreeze() {
        frozenRef.current = !frozenRef.current;
        setIsFrozenUi(frozenRef.current);
        return frozenRef.current;
      },
      isFrozen() {
        return frozenRef.current;
      },
      cycleWaveGain,
      cycleSpectrumMode,
    }));

    const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (e.button === 0) cycleWaveGain();
      else if (e.button === 2) cycleSpectrumMode();
    };

    return (
      <div ref={containerRef} className="visualizer-canvas-container">
        <canvas
          ref={canvasRef}
          className="visualizer-canvas"
          onMouseUp={handleMouseUp}
          onContextMenu={(e) => e.preventDefault()}
          title="Left-click: Waveform Gain | Right-click: Spectrum Mode (LOG / LINEAR / Peak)"
        />
        {isFrozenUi && <div className="freeze-badge">{freezeLabel || 'FROZEN'}</div>}
      </div>
    );
  }
);

WaveCaptureCanvas.displayName = 'WaveCaptureCanvas';
