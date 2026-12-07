import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AboutModal } from './components/AboutModal';
import { JournalPanelCanvas, JournalPanelHandle } from './components/JournalPanelCanvas';
import { KochCopyPadModal } from './components/KochCopyPadModal';
import { ManualModal } from './components/ManualModal';
import { PromptWaveModal } from './components/PromptWaveModal';
import { RotaryKnob } from './components/RotaryKnob';
import {
  SendTrainingResult,
  SendTrainingResultModal,
  SendTrainingSetupModal,
} from './components/SendTrainingModal';
import { SettingsModal } from './components/SettingsModal';
import { SpectrogramCanvas, SpectrogramHandle } from './components/SpectrogramCanvas';
import { WaveCaptureCanvas, WaveCaptureHandle } from './components/WaveCaptureCanvas';
import { AudioFrameData, LakeyAudioEngine } from './core/audioEngine';
import { I18N } from './core/i18n';
import { CwKeyerEngine } from './core/keyerEngine';
import {
  getMorseCode,
  getMorseElements,
  MORSE_TABLE,
  MorseCodeEntry,
  wpmToParams,
} from './core/morseTable';
import { MorseParser } from './core/morseParser';
import { LakeyNetworkEngine, NetworkStatus } from './core/networkEngine';
import { LakeySerialEngine, SerialInputState } from './core/serialEngine';
import {
  AudioInputMode,
  createDefaultSettings,
  exportSettingsToIni,
  formatKeyCodeLabel,
  importSettingsFromIni,
  LakeySettings,
  loadSettings,
  saveSettings,
} from './core/settings';
import {
  buildWaveFilename,
  downloadBlob,
  generateCwWavBlob,
  generateKochSample,
} from './core/wavExport';

type AutoKeyMode = 0 | 1 | 2; // 0 = Manual, 1 = Auto(L/R), 2 = Auto(R/L)
type ActiveModal =
  | null
  | 'settings'
  | 'koch'
  | 'promptWave'
  | 'sendTrainingSetup'
  | 'sendTrainingResult'
  | 'about'
  | 'manual';

interface SendTrainingState {
  active: boolean;
  filename: string;
  queue: string[];
  totalChars: number;
  okChars: number;
  stdWords: number;
  okStdWords: number;
  startTs: number;
  journal: string;
}

const MAX_SEND_QUEUE = 8192;

function sleepAbortable(ms: number, isAborted: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    if (ms <= 0 || isAborted()) {
      resolve();
      return;
    }
    const start = performance.now();
    const tick = () => {
      if (isAborted() || performance.now() - start >= ms) {
        resolve();
        return;
      }
      const rem = ms - (performance.now() - start);
      window.setTimeout(tick, Math.min(rem, 15));
    };
    window.setTimeout(tick, Math.min(ms, 15));
  });
}

export const App: React.FC = () => {
  const [settings, setSettings] = useState<LakeySettings>(() => loadSettings());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const t = I18N[settings.lang];
  const isZh = settings.lang === 'zh';

  // Top nav dropdown state
  const [openMenu, setOpenMenu] = useState<'file' | 'wav' | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const activeModalRef = useRef<ActiveModal>(null);
  activeModalRef.current = activeModal;

  // Interactive states
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [autoKeyMode, setAutoKeyMode] = useState<AutoKeyMode>(0);
  const autoKeyModeRef = useRef<AutoKeyMode>(0);
  autoKeyModeRef.current = autoKeyMode;

  const [disturbOn, setDisturbOn] = useState(false);
  const [cwVisualDown, setCwVisualDown] = useState(false);
  const [pressedMorseChar, setPressedMorseChar] = useState<string | null>(null);
  const [queueText, setQueueText] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const audioStartedRef = useRef<boolean>(false);
  const nwAudioHintShownRef = useRef<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);

  // Koch / Prompt WAV / Send training state
  const [kochSample, setKochSample] = useState('');
  const [lastPromptWaveText, setLastPromptWaveText] = useState('CQ CQ DE BG1VLZ K');
  const [sendTrngUi, setSendTrngUi] = useState<{
    active: boolean;
    remaining: number;
    total: number;
    filename: string;
  }>({ active: false, remaining: 0, total: 0, filename: '' });
  const [sendTrngResult, setSendTrngResult] = useState<SendTrainingResult | null>(null);

  // Network & Serial state
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>({
    active: false,
    localPeerId: settings.peerId,
    peerReady: false,
    connectedPeers: [],
    error: null,
  });
  const [serialConnected, setSerialConnected] = useState(false);
  const [serialInputState, setSerialInputState] = useState<SerialInputState>({
    left: false,
    right: false,
  });

  // Canvas & engine refs
  const waveRef = useRef<WaveCaptureHandle | null>(null);
  const specRef = useRef<SpectrogramHandle | null>(null);
  const recvJpRef = useRef<JournalPanelHandle | null>(null);
  const sendJpRef = useRef<JournalPanelHandle | null>(null);

  const audioRef = useRef<LakeyAudioEngine | null>(null);
  const networkRef = useRef<LakeyNetworkEngine | null>(null);
  const serialRef = useRef<LakeySerialEngine | null>(null);
  const keyerRef = useRef<CwKeyerEngine | null>(null);

  const sendFileInputRef = useRef<HTMLInputElement | null>(null);
  const importIniInputRef = useRef<HTMLInputElement | null>(null);

  // Live keying & queue refs
  const cwFlagRef = useRef<boolean>(false);
  const nwSndStateRef = useRef<boolean>(false);
  const sendQueueRef = useRef<Array<{ char: string; morse: MorseCodeEntry }>>([]);
  const queueRunIdRef = useRef<number>(0);
  const activeQueueRunIdRef = useRef<number | null>(null);
  const unmountedRef = useRef<boolean>(false);

  // Parsers
  const sendParserRef = useRef<MorseParser | null>(null);
  const recvParserRef = useRef<MorseParser | null>(null);
  const nwParserRef = useRef<MorseParser | null>(null);
  const recvIdleCountRef = useRef<number>(99999);
  const sendIdleCountRef = useRef<number>(99999);
  const nwIdleCountRef = useRef<number>(99999);

  const sendTrngRef = useRef<SendTrainingState>({
    active: false,
    filename: '',
    queue: [],
    totalChars: 0,
    okChars: 0,
    stdWords: 0,
    okStdWords: 0,
    startTs: 0,
    journal: '',
  });

  // Apply theme attribute on document root so body & scrollbars match natively
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMsg(null);
    }, 3600);
  }, []);

  const calcSendMaxShort = useCallback((s: LakeySettings) => {
    return Math.max(1, Math.floor((s.longHit * 2) / (Math.max(5, s.sendJournalPeriod) * 3)));
  }, []);

  const calcNwMaxShort = useCallback((s: LakeySettings) => {
    return Math.max(1, Math.floor((s.longHit * 2) / (Math.max(5, s.recvJournalPeriod) * 3)));
  }, []);

  const calcRecvMaxShort = useCallback((s: LakeySettings, sampleRate: number) => {
    return Math.max(
      1,
      Math.floor((s.shortHit * 1.5 * (sampleRate / 1000)) / Math.max(128, s.recvAnalyzeSamples))
    );
  }, []);

  const cwDown = useCallback(() => {
    if (cwFlagRef.current) return;
    cwFlagRef.current = true;
    setCwVisualDown(true);
    // Start Send Training timer on the first actual manual/paddle key press
    if (
      sendTrngRef.current.active &&
      sendTrngRef.current.startTs === 0 &&
      activeQueueRunIdRef.current === null
    ) {
      sendTrngRef.current.startTs = performance.now();
    }
    audioRef.current?.setCwDown(true);
    networkRef.current?.sendKeyState(true);
    if (settingsRef.current.extPortEnable) {
      void serialRef.current?.setKeyDown(true);
    }
  }, []);

  const cwUp = useCallback(() => {
    if (!cwFlagRef.current) return;
    cwFlagRef.current = false;
    setCwVisualDown(false);
    audioRef.current?.setCwDown(false);
    networkRef.current?.sendKeyState(false);
    if (settingsRef.current.extPortEnable) {
      void serialRef.current?.setKeyDown(false);
    }
  }, []);

  const ensureAudioReady = useCallback(() => {
    if (!audioRef.current) return;
    void audioRef.current
      .ensureStarted()
      .then(() => {
        audioStartedRef.current = true;
      })
      .catch(() => {
        // Retryable on next user gesture
      });
  }, []);

  const handleSendWorkOut = useCallback((entry: MorseCodeEntry | null) => {
    const ch = entry ? entry.char : '#';
    sendJpRef.current?.pushChar(ch);

    const trng = sendTrngRef.current;
    // Ignore auto-queue transmissions during manual Send Training
    if (!trng.active || trng.totalChars <= 0 || activeQueueRunIdRef.current !== null) return;

    if (trng.startTs === 0) {
      trng.startTs = performance.now();
    }

    if (trng.queue.length > 0) {
      const expected = trng.queue.shift()!;
      const expUpper = expected.toUpperCase();
      if (entry && expUpper === entry.char) {
        trng.okChars++;
        trng.okStdWords += entry.stdWordLen;
      }
      if (entry) {
        trng.stdWords += entry.stdWordLen;
      } else {
        trng.stdWords += getMorseCode(expUpper).stdWordLen;
      }
    }

    trng.journal += ch;
    setSendTrngUi({
      active: trng.queue.length > 0,
      remaining: trng.queue.length,
      total: trng.totalChars,
      filename: trng.filename,
    });

    if (trng.queue.length === 0) {
      const elapsedSec = Math.max(0.1, (performance.now() - trng.startTs) / 1000);
      const accuracyPct = (trng.okChars * 100) / trng.totalChars;
      const avgWpm = trng.stdWords / (elapsedSec / 60);
      const okWpm = trng.okStdWords / (elapsedSec / 60);
      const zh = settingsRef.current.lang === 'zh';
      const summaryText = zh
        ? `\n用时:\t${elapsedSec.toFixed(1)}秒\n应拍发字符总数:\t${trng.totalChars}\n正确率:\t${accuracyPct.toFixed(1)}%\n平均标准速率:\t${avgWpm.toFixed(1)}wpm\n正确标准速率:\t${okWpm.toFixed(1)}wpm\n(统计不含空格)`
        : `\nElapsed:\t${elapsedSec.toFixed(1)}s\nTotal Chars:\t${trng.totalChars}\nAccuracy:\t${accuracyPct.toFixed(1)}%\nAvg PARIS WPM:\t${avgWpm.toFixed(1)} wpm\nValid PARIS WPM:\t${okWpm.toFixed(1)} wpm\n(Spaces excluded)`;

      trng.active = false;
      setSendTrngResult({
        filename: trng.filename,
        elapsedSec,
        totalChars: trng.totalChars,
        okChars: trng.okChars,
        accuracyPct,
        avgWpm,
        okWpm,
        journalText: trng.journal,
        summaryText,
      });
      setActiveModal('sendTrainingResult');
    }
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    const s = settingsRef.current;

    const sendParser = new MorseParser(
      calcSendMaxShort(s),
      (entry) => handleSendWorkOut(entry),
      (state) => sendJpRef.current?.pushSample(state)
    );
    sendParserRef.current = sendParser;

    const recvParser = new MorseParser(
      calcRecvMaxShort(s, 44100),
      (entry) => recvJpRef.current?.pushChar(entry ? entry.char : '#'),
      (state) => recvJpRef.current?.pushSample(state)
    );
    recvParserRef.current = recvParser;

    const nwParser = new MorseParser(
      calcNwMaxShort(s),
      (entry) => recvJpRef.current?.pushChar(entry ? entry.char : '#'),
      (state) => recvJpRef.current?.pushSample(state)
    );
    nwParserRef.current = nwParser;

    const audio = new LakeyAudioEngine(s.recvAnalyzeSamples);
    audio.setFrequency(s.beepFreq);
    audio.setBaseScale(s.beepVol);
    audio.setSendVolDb(s.sendVolDb);
    audio.setNoiseVolDb(s.noiseVolDb);
    audio.setReceiveParams(s.recvAnalyzeSamples, s.recvFreqStart, s.recvFreqEnd, s.recvThreshold);

    audio.setOnMicError((err) => {
      showToast(`Mic/Line-In error: ${err}`);
      setSettings((prev) => ({ ...prev, audioInputMode: 'loopback' }));
    });

    let lastSeenSampleRate = 44100;
    audio.setOnFrame((frame: AudioFrameData) => {
      if (frame.sampleRate !== lastSeenSampleRate) {
        lastSeenSampleRate = frame.sampleRate;
        recvParserRef.current?.setMaxShortCount(
          calcRecvMaxShort(settingsRef.current, frame.sampleRate)
        );
      }
      waveRef.current?.pushFrame(frame);
      specRef.current?.pushFrame(frame);

      const curr = settingsRef.current;
      const frameMs = (frame.analyzeSamples * 1000) / frame.sampleRate;
      if (frame.cwDetected) {
        recvIdleCountRef.current = 0;
      }
      if (recvIdleCountRef.current < curr.recvIdleLimit) {
        recvParserRef.current?.sample(frame.cwDetected ? 1 : 0);
      }
      recvIdleCountRef.current += frameMs;
    });

    audioRef.current = audio;

    const net = new LakeyNetworkEngine();
    net.setCallbacks({
      onKeyFrame: (state) => {
        const down = state === 1;
        nwSndStateRef.current = down;
        if (down && !audioStartedRef.current && !nwAudioHintShownRef.current) {
          nwAudioHintShownRef.current = true;
          showToast(
            settingsRef.current.lang === 'zh'
              ? '收到网络 CW 信号，请点击页面解锁浏览器音频播放'
              : 'Incoming network CW — click page once to unlock audio'
          );
        }
        audioRef.current?.setNetworkCwDown(down);
      },
      onStatusChange: (status) => {
        setNetworkStatus(status);
      },
      onPeerDiscovered: (peerId) => {
        showToast(`Peer connected: ${peerId}`);
      },
    });
    networkRef.current = net;
    if (s.networkEnabled) {
      net.startup(s.localPort, s.peerId, s.hosts);
    }

    const keyer = new CwKeyerEngine({
      getTiming: () => ({
        shortHit: settingsRef.current.shortHit,
        longHit: settingsRef.current.longHit,
        hitDelay: settingsRef.current.hitDelay,
      }),
      onKeyDown: cwDown,
      onKeyUp: cwUp,
      isPaused: () => pausedRef.current,
    });
    keyer.setMode(s.keyerMode);
    keyerRef.current = keyer;

    const serial = new LakeySerialEngine();
    serial.setConfig({
      outputEnabled: s.extPortEnable,
      pin: s.serialPin,
      invert: s.serialInvert,
      inputEnabled: s.serialInputEnable,
      inputInvert: s.serialInputInvert,
      inputBiasPower: s.serialInputBiasPower,
    });
    serial.setOnInputChange((state) => {
      setSerialInputState(state);
      if (activeModalRef.current !== null) return;
      const mode = autoKeyModeRef.current;
      if (mode === 0) {
        if (state.left) {
          ensureAudioReady();
          cwDown();
        } else {
          cwUp();
        }
      } else {
        if (state.left || state.right) ensureAudioReady();
        const diDown = mode === 1 ? state.left : state.right;
        const dahDown = mode === 1 ? state.right : state.left;
        keyerRef.current?.setDiPaddle(diDown);
        keyerRef.current?.setDahPaddle(dahDown);
      }
    });
    serialRef.current = serial;

    return () => {
      unmountedRef.current = true;
      keyer.stop();
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      net.shutdown();
      void serial.disconnect();
      audio.dispose();
    };
  }, [
    calcNwMaxShort,
    calcRecvMaxShort,
    calcSendMaxShort,
    cwDown,
    cwUp,
    ensureAudioReady,
    handleSendWorkOut,
    showToast,
  ]);

  useEffect(() => {
    const period = Math.max(5, settings.sendJournalPeriod);
    const id = window.setInterval(() => {
      if (cwFlagRef.current) {
        sendIdleCountRef.current = 0;
      }
      if (sendIdleCountRef.current < settingsRef.current.sendIdleLimit) {
        sendParserRef.current?.sample(cwFlagRef.current ? 1 : 0);
      }
      sendIdleCountRef.current += period;
    }, period);
    return () => clearInterval(id);
  }, [settings.sendJournalPeriod]);

  useEffect(() => {
    const period = Math.max(5, settings.recvJournalPeriod);
    const id = window.setInterval(() => {
      const curr = settingsRef.current;
      if (!curr.networkEnabled) return;
      if (nwSndStateRef.current) {
        nwIdleCountRef.current = 0;
      }
      // Decode incoming network CW via dedicated period-calibrated parser whenever
      // loopback FFT isn't already monitoring it (cold start or Mic/Line-In mode).
      const loopbackActive = audioStartedRef.current && curr.audioInputMode === 'loopback';
      if (!loopbackActive && nwIdleCountRef.current < curr.recvIdleLimit) {
        nwParserRef.current?.sample(nwSndStateRef.current ? 1 : 0);
      }
      nwIdleCountRef.current += period;
    }, period);
    return () => clearInterval(id);
  }, [settings.recvJournalPeriod]);

  useEffect(() => {
    saveSettings(settings);
    const audio = audioRef.current;
    if (audio) {
      audio.setFrequency(settings.beepFreq);
      audio.setBaseScale(settings.beepVol);
      audio.setSendVolDb(settings.sendVolDb);
      audio.setNoiseVolDb(settings.noiseVolDb);
      audio.setReceiveParams(
        settings.recvAnalyzeSamples,
        settings.recvFreqStart,
        settings.recvFreqEnd,
        settings.recvThreshold
      );
      recvParserRef.current?.setMaxShortCount(calcRecvMaxShort(settings, audio.getSampleRate()));
    }
    sendParserRef.current?.setMaxShortCount(calcSendMaxShort(settings));
    nwParserRef.current?.setMaxShortCount(calcNwMaxShort(settings));
    keyerRef.current?.setMode(settings.keyerMode);
    specRef.current?.setBrightness(settings.specBrightnessDb);
    serialRef.current?.setConfig({
      outputEnabled: settings.extPortEnable,
      pin: settings.serialPin,
      invert: settings.serialInvert,
      inputEnabled: settings.serialInputEnable,
      inputInvert: settings.serialInputInvert,
      inputBiasPower: settings.serialInputBiasPower,
    });
  }, [settings, calcNwMaxShort, calcRecvMaxShort, calcSendMaxShort]);

  const syncQueueLabel = useCallback(() => {
    setQueueText(sendQueueRef.current.map((item) => item.char).join(''));
  }, []);

  const runSendQueue = useCallback(async () => {
    const myRunId = queueRunIdRef.current;
    if (activeQueueRunIdRef.current === myRunId) return;
    activeQueueRunIdRef.current = myRunId;

    const isAborted = () => unmountedRef.current || queueRunIdRef.current !== myRunId;

    try {
      while (
        !isAborted() &&
        sendQueueRef.current.length > 0 &&
        !pausedRef.current &&
        autoKeyModeRef.current === 0
      ) {
        const item = sendQueueRef.current[0];
        if (!item) break;

        const s = settingsRef.current;
        if (item.morse.char !== '_') {
          const elements = getMorseElements(item.morse);
          for (const el of elements) {
            if (isAborted()) break;
            const hitMs = el === 'di' ? s.shortHit : s.longHit;
            cwDown();
            await sleepAbortable(hitMs, isAborted);
            cwUp();
            await sleepAbortable(s.hitDelay, isAborted);
          }
        } else {
          await sleepAbortable(s.wordDelay, isAborted);
        }

        if (isAborted()) break;

        sendQueueRef.current.shift();
        syncQueueLabel();

        await sleepAbortable(settingsRef.current.letterDelay, isAborted);
      }
    } finally {
      if (activeQueueRunIdRef.current === myRunId) {
        activeQueueRunIdRef.current = null;
      }
    }
  }, [cwDown, cwUp, syncQueueLabel]);

  const setPaddleSide = useCallback(
    (side: 'left' | 'right', down: boolean) => {
      const mode = autoKeyModeRef.current;
      if (mode === 0) return;
      if (down) ensureAudioReady();
      const isDi = (mode === 1 && side === 'left') || (mode === 2 && side === 'right');
      if (isDi) {
        keyerRef.current?.setDiPaddle(down);
      } else {
        keyerRef.current?.setDahPaddle(down);
      }
    },
    [ensureAudioReady]
  );

  const pushTextToSendQueue = useCallback(
    (text: string) => {
      ensureAudioReady();
      for (let i = 0; i < text.length; i++) {
        if (sendQueueRef.current.length >= MAX_SEND_QUEUE) break;
        const ch = text[i];
        if (ch === '\r' || ch === '\n' || ch === '\t') continue;
        const morse = getMorseCode(ch);
        sendQueueRef.current.push({ char: morse.char, morse });
      }
      syncQueueLabel();
      if (autoKeyModeRef.current !== 0) {
        keyerRef.current?.stop();
        autoKeyModeRef.current = 0;
        setAutoKeyMode(0);
      }
      void runSendQueue();
    },
    [ensureAudioReady, runSendQueue, syncQueueLabel]
  );

  const clearSendQueue = useCallback(() => {
    queueRunIdRef.current += 1;
    sendQueueRef.current = [];
    syncQueueLabel();
    cwUp();
  }, [cwUp, syncQueueLabel]);

  const pushSingleMorseEntry = useCallback(
    (entry: MorseCodeEntry) => {
      ensureAudioReady();
      if (sendQueueRef.current.length >= MAX_SEND_QUEUE) return;
      sendQueueRef.current.push({ char: entry.char, morse: entry });
      syncQueueLabel();
      if (autoKeyModeRef.current !== 0) {
        keyerRef.current?.stop();
        autoKeyModeRef.current = 0;
        setAutoKeyMode(0);
      }
      void runSendQueue();
    },
    [ensureAudioReady, runSendQueue, syncQueueLabel]
  );

  const handleTogglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      if (!next) {
        void runSendQueue();
        keyerRef.current?.resumeIfHeld();
      }
      return next;
    });
  }, [runSendQueue]);

  const handleCycleAutoKey = useCallback(() => {
    setAutoKeyMode((prev) => {
      const next = ((prev + 1) % 3) as AutoKeyMode;
      keyerRef.current?.stop();
      autoKeyModeRef.current = next;
      if (next === 0 && sendQueueRef.current.length > 0 && !pausedRef.current) {
        void runSendQueue();
      }
      return next;
    });
  }, [runSendQueue]);

  const handleToggleDisturb = useCallback(() => {
    ensureAudioReady();
    setDisturbOn((prev) => {
      const next = !prev;
      audioRef.current?.setDisturbOn(next);
      return next;
    });
  }, [ensureAudioReady]);

  const handleChooseSendFile = useCallback(() => {
    sendFileInputRef.current?.click();
  }, []);

  const handleSendFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        pushTextToSendQueue(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleSendVolChange = useCallback((db: number) => {
    setSettings((prev) => ({ ...prev, sendVolDb: db }));
  }, []);

  const handleSpeedChange = useCallback((wpm: number) => {
    const p = wpmToParams(wpm);
    setSettings((prev) => ({
      ...prev,
      sendSpeedWpm: wpm,
      shortHit: p.di,
      longHit: p.dah,
      hitDelay: p.hdelay,
      letterDelay: p.ldelay,
      wordDelay: p.wdelay,
    }));
  }, []);

  const handleSpecGainChange = useCallback((db: number) => {
    setSettings((prev) => ({ ...prev, specBrightnessDb: db }));
  }, []);

  const handleNoiseVolChange = useCallback((db: number) => {
    setSettings((prev) => ({ ...prev, noiseVolDb: db }));
  }, []);

  const handleCwPadDown = (btn: 0 | 2) => {
    ensureAudioReady();
    if (autoKeyModeRef.current !== 0) {
      setPaddleSide(btn === 0 ? 'left' : 'right', true);
    } else {
      cwDown();
    }
  };

  const handleCwPadUp = (btn?: 0 | 2) => {
    if (autoKeyModeRef.current !== 0) {
      if (btn === 0) setPaddleSide('left', false);
      else if (btn === 2) setPaddleSide('right', false);
      else keyerRef.current?.stop();
    } else {
      cwUp();
    }
  };

  const handleSelectInputMode = async (nextMode: AudioInputMode) => {
    if (settings.audioInputMode === nextMode) return;
    setSettings((prev) => ({ ...prev, audioInputMode: nextMode }));
    audioStartedRef.current = true;
    const ok = await audioRef.current?.setInputMode(nextMode);
    if (!ok && nextMode === 'mic') {
      setSettings((prev) => ({ ...prev, audioInputMode: 'loopback' }));
    }
  };

  const handleStartKoch = useCallback(() => {
    setOpenMenu(null);
    if (settingsRef.current.kochChars.trim().length < 2) {
      window.alert(I18N[settingsRef.current.lang].kochMinCharsErr);
      return;
    }
    ensureAudioReady();
    const sample = generateKochSample(
      settingsRef.current.kochChars,
      settingsRef.current.kochWordLen
    );
    setKochSample(sample);
    setActiveModal('koch');
  }, [ensureAudioReady]);

  const handleGenerateKochWave = useCallback(() => {
    setOpenMenu(null);
    if (settingsRef.current.kochChars.trim().length < 2) {
      window.alert(I18N[settingsRef.current.lang].kochMinCharsErr);
      return;
    }
    const sample = generateKochSample(
      settingsRef.current.kochChars,
      settingsRef.current.kochWordLen
    );
    const blob = generateCwWavBlob(sample, settingsRef.current);
    const filename = buildWaveFilename(`koch_${settingsRef.current.kochChars}`);
    downloadBlob(blob, filename);
    showToast(`WAV: ${filename}`);
  }, [showToast]);

  const handleGeneratePromptWave = useCallback(
    (text: string) => {
      setLastPromptWaveText(text);
      const blob = generateCwWavBlob(text, settingsRef.current);
      const filename = buildWaveFilename(text);
      downloadBlob(blob, filename);
      showToast(`WAV: ${filename}`);
    },
    [showToast]
  );

  const handleStartSendTraining = useCallback(
    (text: string, filename: string) => {
      const chars: string[] = [];
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === '\n' || ch === '\r' || ch === '\t' || ch === ' ') continue;
        chars.push(ch);
      }
      if (chars.length === 0) return;

      // Clear any leftover send queue & parser state before starting manual Send Training
      clearSendQueue();
      sendParserRef.current?.reset();

      sendTrngRef.current = {
        active: true,
        filename,
        queue: chars,
        totalChars: chars.length,
        okChars: 0,
        stdWords: 0,
        okStdWords: 0,
        startTs: 0, // starts counting on first manual/paddle key press
        journal: '',
      };
      setSendTrngUi({
        active: true,
        remaining: chars.length,
        total: chars.length,
        filename,
      });
    },
    [clearSendQueue]
  );

  const handleStopSendTraining = useCallback(() => {
    sendTrngRef.current.active = false;
    sendTrngRef.current.queue = [];
    sendTrngRef.current.totalChars = 0;
    setSendTrngUi({ active: false, remaining: 0, total: 0, filename: '' });
  }, []);

  const handleSaveSettings = useCallback((next: LakeySettings) => {
    const prev = settingsRef.current;
    const netChanged =
      prev.networkEnabled !== next.networkEnabled ||
      prev.localPort !== next.localPort ||
      prev.peerId !== next.peerId ||
      JSON.stringify(prev.hosts) !== JSON.stringify(next.hosts);

    setSettings(next);
    if (netChanged) {
      if (next.networkEnabled) {
        networkRef.current?.startup(next.localPort, next.peerId, next.hosts);
      } else {
        networkRef.current?.shutdown();
      }
    }
  }, []);

  const handleExportIni = () => {
    setOpenMenu(null);
    const ini = exportSettingsToIni(settings);
    downloadBlob(new Blob([ini], { type: 'text/plain;charset=utf-8' }), 'lakey.ini');
  };

  const handleImportIni = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const imported = importSettingsFromIni(reader.result, settingsRef.current);
        handleSaveSettings(imported);
        showToast('lakey.ini loaded');
      }
    };
    reader.readAsText(file);
  };

  const handleResetDefaults = () => {
    setOpenMenu(null);
    const defs = createDefaultSettings();
    defs.lang = settings.lang;
    defs.theme = settings.theme;
    handleSaveSettings(defs);
    showToast(settings.lang === 'zh' ? '已恢复默认配置' : 'Reset to default settings');
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!activeModalRef.current) handleStartKoch();
        return;
      }
      if (e.altKey && (e.key === '?' || e.key === '/')) {
        e.preventDefault();
        setActiveModal('about');
        return;
      }

      if (activeModalRef.current !== null) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const keyCode = e.keyCode || e.which;

      if (e.key === 'Pause' || keyCode === 19) {
        e.preventDefault();
        waveRef.current?.toggleFreeze();
        return;
      }
      if (e.key === 'F5' || keyCode === 116) {
        e.preventDefault();
        handleTogglePause();
        return;
      }
      if (e.key === 'F6' || keyCode === 117) {
        e.preventDefault();
        handleChooseSendFile();
        return;
      }
      if (e.key === 'F7' || keyCode === 118) {
        e.preventDefault();
        handleToggleDisturb();
        return;
      }
      if (e.key === 'Tab' || keyCode === 9) {
        e.preventDefault();
        handleCycleAutoKey();
        return;
      }

      const s = settingsRef.current;
      const matchesStraightKey =
        e.code === s.cwKeyCodeStr ||
        (s.cwKeyCodeStr === 'Enter' && e.code === 'NumpadEnter') ||
        (!s.cwKeyCodeStr && keyCode === s.cwKeyCode);

      if (autoKeyModeRef.current !== 0) {
        const isLeftPaddle =
          e.code === s.leftPaddleCode ||
          (s.leftPaddleCode !== 'ArrowRight' &&
            s.rightPaddleCode !== 'ArrowLeft' &&
            e.code === 'ArrowLeft');
        const isRightPaddle =
          e.code === s.rightPaddleCode ||
          (s.leftPaddleCode !== 'ArrowRight' &&
            s.rightPaddleCode !== 'ArrowLeft' &&
            e.code === 'ArrowRight');

        if (isLeftPaddle || isRightPaddle) {
          e.preventDefault();
          if (document.activeElement instanceof HTMLButtonElement) {
            document.activeElement.blur();
          }
          if (!e.repeat) {
            setPaddleSide(isLeftPaddle ? 'left' : 'right', true);
          }
          return;
        }
      }

      if (matchesStraightKey) {
        e.preventDefault();
        if (document.activeElement instanceof HTMLButtonElement) {
          document.activeElement.blur();
        }
        if (!e.repeat) {
          ensureAudioReady();
          cwDown();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key.length === 1) {
        const ch = e.key.toUpperCase();
        const isSpace = ch === ' ';
        const match = isSpace
          ? MORSE_TABLE[MORSE_TABLE.length - 1]
          : ch === ')'
            ? MORSE_TABLE.find((m) => m.char === '(')
            : MORSE_TABLE.find((m) => m.char === ch) ||
              (ch === ',' ? getMorseCode(',') : undefined);

        if (match) {
          e.preventDefault();
          if (isSpace && document.activeElement instanceof HTMLButtonElement) {
            document.activeElement.blur();
          }
          if (!e.repeat) {
            setPressedMorseChar(match.char);
            pushSingleMorseEntry(match);
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (activeModalRef.current !== null) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const s = settingsRef.current;
      const keyCode = e.keyCode || e.which;
      const matchesStraightKey =
        e.code === s.cwKeyCodeStr ||
        (s.cwKeyCodeStr === 'Enter' && e.code === 'NumpadEnter') ||
        (!s.cwKeyCodeStr && keyCode === s.cwKeyCode);

      if (autoKeyModeRef.current !== 0) {
        const isLeftPaddle =
          e.code === s.leftPaddleCode ||
          (s.leftPaddleCode !== 'ArrowRight' &&
            s.rightPaddleCode !== 'ArrowLeft' &&
            e.code === 'ArrowLeft');
        const isRightPaddle =
          e.code === s.rightPaddleCode ||
          (s.leftPaddleCode !== 'ArrowRight' &&
            s.rightPaddleCode !== 'ArrowLeft' &&
            e.code === 'ArrowRight');

        if (isLeftPaddle || isRightPaddle) {
          e.preventDefault();
          setPaddleSide(isLeftPaddle ? 'left' : 'right', false);
          return;
        }
      }

      if (matchesStraightKey) {
        e.preventDefault();
        cwUp();
        return;
      }
      if (e.key === ' ' || keyCode === 32) {
        e.preventDefault();
      }
      setPressedMorseChar(null);
    };

    const onBlur = () => {
      keyerRef.current?.stop();
      cwUp();
      setPressedMorseChar(null);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cwDown,
    cwUp,
    ensureAudioReady,
    handleChooseSendFile,
    handleCycleAutoKey,
    handleStartKoch,
    handleToggleDisturb,
    handleTogglePause,
    pushSingleMorseEntry,
    setPaddleSide,
  ]);

  useEffect(() => {
    if (!openMenu) return;
    const onDocClick = () => setOpenMenu(null);
    window.addEventListener('click', onDocClick);
    return () => window.removeEventListener('click', onDocClick);
  }, [openMenu]);

  // Classic column-major 7x6 ordering flattened row-by-row OR column flex
  const morseColumns: MorseCodeEntry[][] = [];
  for (let col = 0; col < 7; col++) {
    morseColumns.push(MORSE_TABLE.slice(col * 6, col * 6 + 6));
  }

  const autoKeyLabel =
    autoKeyMode === 0 ? t.btnManual : autoKeyMode === 1 ? t.btnAutoLR : t.btnAutoRL;

  const keyerShortName =
    settings.keyerMode === 'iambicB'
      ? 'Iambic B'
      : settings.keyerMode === 'iambicA'
        ? 'Iambic A'
        : settings.keyerMode === 'bug'
          ? 'Bug'
          : 'Classic';

  const straightKeyLabel = formatKeyCodeLabel(settings.cwKeyCodeStr);
  const leftPaddleLabel = formatKeyCodeLabel(settings.leftPaddleCode);
  const rightPaddleLabel = formatKeyCodeLabel(settings.rightPaddleCode);

  return (
    <div className="app-shell">
      {/* Modern Full-Width Web Header / Navigation Bar */}
      <header className="web-header" onClick={(e) => e.stopPropagation()}>
        <div className="header-inner">
          <div className="header-brand">
            <img src="./favicon.svg" alt="" className="brand-icon" />
            <div className="brand-titles">
              <span className="brand-name">Lakey Web</span>
              <span className="brand-ver">v2.2 Paper</span>
            </div>
            <div className="header-telemetry">
              <span className="telemetry-pill">{Math.round(settings.beepFreq)} Hz</span>
              <span className="telemetry-pill">{Math.round(settings.sendSpeedWpm)} WPM</span>
              {networkStatus.active && (
                <button
                  type="button"
                  className="telemetry-pill online"
                  onClick={() => setActiveModal('settings')}
                  title={`Peer ID: ${networkStatus.localPeerId} | Ch: ${settings.localPort}`}
                >
                  ● {networkStatus.localPeerId} ({networkStatus.connectedPeers.length})
                </button>
              )}
              {serialConnected && (
                <button
                  type="button"
                  className="telemetry-pill serial"
                  onClick={() => setActiveModal('settings')}
                >
                  SERIAL {settings.serialPin.toUpperCase()}
                </button>
              )}
            </div>
          </div>

          <nav className="header-nav">
            <button
              type="button"
              className="nav-btn accent"
              onClick={handleStartKoch}
              title="Ctrl+K"
            >
              {t.toolsKochStart}
            </button>

            {sendTrngUi.active ? (
              <button
                type="button"
                className="nav-btn warn"
                onClick={handleStopSendTraining}
              >
                {t.sendTrngActiveBanner} ({sendTrngUi.total - sendTrngUi.remaining}/{sendTrngUi.total}) ×
              </button>
            ) : (
              <button
                type="button"
                className="nav-btn"
                onClick={() => setActiveModal('sendTrainingSetup')}
              >
                {isZh ? '发送训练' : 'Send Train'}
              </button>
            )}

            {/* WAV Export Dropdown */}
            <div className="nav-dropdown-wrap">
              <button
                type="button"
                className={`nav-btn ${openMenu === 'wav' ? 'open' : ''}`}
                onClick={() => setOpenMenu((m) => (m === 'wav' ? null : 'wav'))}
              >
                {isZh ? '导出 WAV ▾' : 'WAV ▾'}
              </button>
              {openMenu === 'wav' && (
                <div className="web-dropdown">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      setActiveModal('promptWave');
                    }}
                  >
                    <span>{t.toolsPromptWave}</span>
                  </button>
                  <button type="button" onClick={handleGenerateKochWave}>
                    <span>{t.toolsKochWave}</span>
                  </button>
                </div>
              )}
            </div>

            {/* File / INI Config Dropdown */}
            <div className="nav-dropdown-wrap">
              <button
                type="button"
                className={`nav-btn ${openMenu === 'file' ? 'open' : ''}`}
                onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
              >
                {isZh ? '文件/配置 ▾' : 'File/Config ▾'}
              </button>
              {openMenu === 'file' && (
                <div className="web-dropdown">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      handleChooseSendFile();
                    }}
                  >
                    <span>{t.fileOpenSend}</span>
                    <kbd>F6</kbd>
                  </button>
                  <div className="dropdown-sep" />
                  <button type="button" onClick={handleExportIni}>
                    <span>{t.fileExportIni}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      importIniInputRef.current?.click();
                    }}
                  >
                    <span>{t.fileImportIni}</span>
                  </button>
                  <button type="button" onClick={handleResetDefaults}>
                    <span>{t.fileResetDefaults}</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="nav-btn"
              onClick={() => setActiveModal('settings')}
            >
              {isZh ? '设置' : 'Settings'}
            </button>

            <button
              type="button"
              className="nav-btn"
              onClick={() => setActiveModal('manual')}
            >
              {isZh ? '手册' : 'Guide'}
            </button>

            <button
              type="button"
              className="nav-btn"
              onClick={() => setActiveModal('about')}
              title="Alt+?"
            >
              {isZh ? '关于' : 'About'}
            </button>

            <div className="header-divider" />

            <button
              type="button"
              className="icon-pill"
              onClick={() =>
                setSettings((prev) => ({
                  ...prev,
                  theme: prev.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              title={isZh ? '切换深色 / 浅色主题' : 'Toggle Dark / Light theme'}
            >
              {settings.theme === 'dark' ? '☀' : '☾'}
            </button>

            <button
              type="button"
              className="icon-pill lang"
              onClick={() =>
                setSettings((prev) => ({ ...prev, lang: prev.lang === 'zh' ? 'en' : 'zh' }))
              }
              title="Switch Chinese / English UI"
            >
              {isZh ? 'EN' : '中文'}
            </button>

            <a
              className="icon-pill github-link"
              href="https://github.com/Loongyuan-Lee/Lakey-Web"
              target="_blank"
              rel="noopener noreferrer"
              title="GitHub: Loongyuan-Lee/Lakey-Web"
              aria-label="GitHub Repository"
            >
              <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true">
                <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
              </svg>
            </a>
          </nav>
        </div>
      </header>

      {/* Main Full-Viewport Responsive Workbench */}
      <main className="workbench-main">
        {/* Row 1: Oscilloscope/FFT Spectrum + Waterfall Spectrogram */}
        <section className="visualizers-grid">
          <div className="panel-card visualizer-card">
            <div className="card-header">
              <div className="card-title-group">
                <span className="card-title">
                  {isZh ? '示波器 & FFT 频谱分析' : 'Oscilloscope & FFT Spectrum'}
                </span>
                <span className="card-meta">
                  {settings.recvFreqStart}–{settings.recvFreqEnd} Hz · {settings.recvAnalyzeSamples} pts
                </span>
              </div>
              <div className="card-tools">
                <div className="segmented-control">
                  <button
                    type="button"
                    className={settings.audioInputMode === 'loopback' ? 'active' : ''}
                    onClick={() => void handleSelectInputMode('loopback')}
                  >
                    {t.inputLoopback}
                  </button>
                  <button
                    type="button"
                    className={settings.audioInputMode === 'mic' ? 'active mic' : ''}
                    onClick={() => void handleSelectInputMode('mic')}
                  >
                    {t.inputMic}
                  </button>
                </div>
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => waveRef.current?.cycleWaveGain()}
                  title={isZh ? '左键点击画布也可切换波形增益' : 'Cycle waveform gain'}
                >
                  W
                </button>
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => waveRef.current?.cycleSpectrumMode()}
                  title={isZh ? '右键点击画布也可切换 LOG/LINEAR' : 'Cycle spectrum scale'}
                >
                  LOG/LIN
                </button>
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => waveRef.current?.toggleFreeze()}
                  title="Pause"
                >
                  {isZh ? '冻结' : 'Freeze'}
                </button>
              </div>
            </div>
            <div className="visualizer-stage">
              <WaveCaptureCanvas
                ref={waveRef}
                recvFreqStart={settings.recvFreqStart}
                recvFreqEnd={settings.recvFreqEnd}
                recvThreshold={settings.recvThreshold}
                freezeLabel={t.freezeHint}
              />
            </div>
          </div>

          <div className="panel-card visualizer-card">
            <div className="card-header">
              <div className="card-title-group">
                <span className="card-title">
                  {isZh ? '时频瀑布图 (Spectrogram)' : 'Waterfall Spectrogram'}
                </span>
                <span className="card-meta">
                  {isZh ? '低频在下 · 右键缩放' : 'Low freq bottom · Right-click zoom'}
                </span>
              </div>
              <div className="card-tools">
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => specRef.current?.toggleZoom()}
                >
                  1:1 BIN
                </button>
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => specRef.current?.clear()}
                >
                  {isZh ? '清空' : 'Clear'}
                </button>
              </div>
            </div>
            <div className="visualizer-stage">
              <SpectrogramCanvas
                ref={specRef}
                initialBrightnessDb={settings.specBrightnessDb}
              />
            </div>
          </div>
        </section>

        {/* Row 2: Receive & Send Real-Time Morse Decode Strips */}
        <section className="journals-grid">
          <div className="panel-card journal-card">
            <div className="card-header compact">
              <div className="card-title-group">
                <span className="status-dot recv" />
                <span className="card-title">{t.recvLabel}</span>
                <span className="card-meta">
                  {settings.audioInputMode === 'mic' ? t.inputMic : t.inputLoopback}
                </span>
              </div>
              <button
                type="button"
                className="mini-tool-btn"
                onClick={() => recvJpRef.current?.clear()}
              >
                {isZh ? '清空' : 'Clear'}
              </button>
            </div>
            <JournalPanelCanvas ref={recvJpRef} theme={settings.theme} accent="recv" />
          </div>

          <div className="panel-card journal-card">
            <div className="card-header compact">
              <div className="card-title-group">
                <span className={`status-dot send ${cwVisualDown ? 'lit' : ''}`} />
                <span className="card-title">{t.sendLabel}</span>
                {queueText.length > 0 && (
                  <span className="queue-pill" title={queueText}>
                    {isZh ? '待发队列' : 'Queue'} ({queueText.length}): {queueText.slice(0, 28)}
                    {queueText.length > 28 ? '…' : ''}
                  </span>
                )}
              </div>
              <div className="card-tools">
                {queueText.length > 0 && (
                  <button
                    type="button"
                    className="mini-tool-btn danger"
                    onClick={clearSendQueue}
                  >
                    {isZh ? '清队列' : 'Stop Queue'}
                  </button>
                )}
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => sendJpRef.current?.clear()}
                >
                  {isZh ? '清空' : 'Clear'}
                </button>
              </div>
            </div>
            <JournalPanelCanvas ref={sendJpRef} theme={settings.theme} accent="send" />
          </div>
        </section>

        {/* Row 3: 42-Key Morse Keypad + Rotary Knobs & CW Key Console */}
        <section className="controls-grid">
          {/* Left: 42-Key Morse Code Keypad */}
          <div className="panel-card keypad-card">
            <div className="card-header compact">
              <div className="card-title-group">
                <span className="card-title">
                  {isZh ? '摩尔斯电码速发键盘 (42 键)' : 'Morse Code Keypad (42 Keys)'}
                </span>
                <span className="card-meta">
                  {isZh ? '点击或直接键盘输入发报' : 'Click or type on keyboard to transmit'}
                </span>
              </div>
            </div>
            <div className="morse-grid">
              {morseColumns.map((col, colIdx) => (
                <div key={colIdx} className="morse-col">
                  {col.map((entry) => {
                    const isPressed = pressedMorseChar === entry.char;
                    return (
                      <button
                        key={entry.char}
                        type="button"
                        className={`morse-btn ${isPressed ? 'pressed' : ''}`}
                        onPointerDown={() => setPressedMorseChar(entry.char)}
                        onPointerUp={() => setPressedMorseChar(null)}
                        onPointerLeave={() => {
                          if (pressedMorseChar === entry.char) setPressedMorseChar(null);
                        }}
                        onPointerCancel={() => {
                          if (pressedMorseChar === entry.char) setPressedMorseChar(null);
                        }}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          pushSingleMorseEntry(entry);
                        }}
                        title={`${entry.char === '_' ? 'Space' : entry.char}  ${entry.pattern}`}
                      >
                        <span className="morse-char">{entry.char}</span>
                        <span className="morse-dots">{entry.pattern || 'SPC'}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Right: 4 Rotary Knobs + 4 Mode Buttons + Large CW Key Pad */}
          <div className="panel-card keyer-card">
            <div className="knobs-row">
              <RotaryKnob
                label={t.tunerSendVol}
                unit="dB"
                min={-80}
                max={0}
                value={settings.sendVolDb}
                defaultValue={-6}
                onChange={handleSendVolChange}
              />
              <RotaryKnob
                label={t.tunerSendSpeed}
                unit="wpm"
                min={5}
                max={30}
                value={settings.sendSpeedWpm}
                defaultValue={20}
                onChange={handleSpeedChange}
              />
              <RotaryKnob
                label={t.tunerSpecGain}
                unit="dB"
                min={-60}
                max={60}
                value={settings.specBrightnessDb}
                defaultValue={12}
                onChange={handleSpecGainChange}
              />
              <RotaryKnob
                label={t.tunerNoiseVol}
                unit="dB"
                min={-80}
                max={0}
                value={settings.noiseVolDb}
                defaultValue={-12}
                onChange={handleNoiseVolChange}
              />
            </div>

            <div className="action-buttons-row">
              <button
                type="button"
                className="la-btn"
                onClick={handleChooseSendFile}
                title="F6"
              >
                <span>{t.btnFile}</span>
                <kbd>F6</kbd>
              </button>
              <button
                type="button"
                className={`la-btn ${paused ? 'locked' : ''}`}
                onClick={handleTogglePause}
                title="F5"
              >
                <span>{paused ? t.btnContinue : t.btnPause}</span>
                <kbd>F5</kbd>
              </button>
              <button
                type="button"
                className={`la-btn ${autoKeyMode !== 0 ? 'locked' : ''}`}
                onClick={handleCycleAutoKey}
                title="Tab"
              >
                <span>{autoKeyLabel}</span>
                <kbd>Tab</kbd>
              </button>
              <button
                type="button"
                className={`la-btn ${disturbOn ? 'locked warn' : ''}`}
                onClick={handleToggleDisturb}
                title="F7"
              >
                <span>{t.btnDisturb}</span>
                <kbd>F7</kbd>
              </button>
            </div>

            <button
              type="button"
              className={`cw-key-pad ${cwVisualDown ? 'down' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault();
                if (e.button === 0 || e.button === 2) {
                  handleCwPadDown(e.button);
                }
              }}
              onMouseUp={(e) => {
                e.preventDefault();
                if (e.button === 0 || e.button === 2) {
                  handleCwPadUp(e.button);
                } else {
                  handleCwPadUp();
                }
              }}
              onMouseLeave={() => {
                if (cwVisualDown || autoKeyModeRef.current !== 0) {
                  handleCwPadUp();
                }
              }}
              onTouchStart={(e) => {
                e.preventDefault();
                handleCwPadDown(0);
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                handleCwPadUp(0);
              }}
              onContextMenu={(e) => e.preventDefault()}
            >
              <div className="cw-pad-top-indicator">
                <span className={`cw-led ${cwVisualDown ? 'on' : ''}`} />
                <span className="cw-mode-tag">
                  {autoKeyMode === 0 ? autoKeyLabel : `${keyerShortName} · ${autoKeyLabel}`}
                </span>
              </div>
              <span className="cw-key-label">{t.btnCw}</span>
              <span className="cw-paddle-hint">
                {autoKeyMode === 0
                  ? isZh
                    ? `按住此键板或键盘 [${straightKeyLabel}] 拍发`
                    : `Hold pad or [${straightKeyLabel}] key to transmit`
                  : autoKeyMode === 1
                    ? `L / ${leftPaddleLabel} : · (Di)    |    R / ${rightPaddleLabel} : — (${settings.keyerMode === 'bug' ? 'Manual Dah' : 'Dah'})`
                    : `L / ${leftPaddleLabel} : — (${settings.keyerMode === 'bug' ? 'Manual Dah' : 'Dah'})    |    R / ${rightPaddleLabel} : · (Di)`}
              </span>
            </button>
          </div>
        </section>
      </main>

      {/* Subtle Web Footer with Author Profile, Web Repo & Original Lakey Source */}
      <footer className="web-footer">
        <div className="footer-inner">
          <div className="footer-links">
            <span>Lakey Web v2.2</span>
            <span className="footer-sep">·</span>
            <span>
              {isZh ? '网页版作者：' : 'Web by '}
              <a
                href="https://github.com/Loongyuan-Lee"
                target="_blank"
                rel="noopener noreferrer"
              >
                Loongyuan-Lee
              </a>
            </span>
            <span className="footer-sep">·</span>
            <a
              href="https://github.com/Loongyuan-Lee/Lakey-Web"
              target="_blank"
              rel="noopener noreferrer"
            >
              {isZh ? '本项目仓库' : 'Lakey-Web Repo'}
            </a>
            <span className="footer-sep">·</span>
            <span>
              {isZh ? '致敬原版源库：' : 'Original Source: '}
              <a
                href="https://github.com/idirect3d/lakey"
                target="_blank"
                rel="noopener noreferrer"
              >
                idirect3d/lakey (BG1VLZ)
              </a>
            </span>
          </div>
          <div className="footer-license">GPL-3.0 · VY 73</div>
        </div>
      </footer>

      {/* Hidden file pickers */}
      <input
        ref={sendFileInputRef}
        type="file"
        accept=".txt,text/plain"
        style={{ display: 'none' }}
        onChange={handleSendFileSelected}
      />
      <input
        ref={importIniInputRef}
        type="file"
        accept=".ini,.txt"
        style={{ display: 'none' }}
        onChange={handleImportIni}
      />

      {toastMsg && <div className="lakey-toast">{toastMsg}</div>}

      {/* Modals */}
      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          t={t}
          networkStatus={networkStatus}
          serialConnected={serialConnected}
          serialInputState={serialInputState}
          onConnectSerial={async () => {
            const ok = (await serialRef.current?.connect()) || false;
            setSerialConnected(ok);
            return ok;
          }}
          onDisconnectSerial={async () => {
            await serialRef.current?.disconnect();
            setSerialConnected(false);
          }}
          onSave={handleSaveSettings}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'koch' && (
        <KochCopyPadModal
          sampleText={kochSample}
          t={t}
          onStartTransmit={(text) => pushTextToSendQueue(text)}
          onStopTransmit={clearSendQueue}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'promptWave' && (
        <PromptWaveModal
          t={t}
          initialText={lastPromptWaveText}
          onGenerate={handleGeneratePromptWave}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'sendTrainingSetup' && (
        <SendTrainingSetupModal
          t={t}
          onStart={handleStartSendTraining}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'sendTrainingResult' && sendTrngResult && (
        <SendTrainingResultModal
          t={t}
          result={sendTrngResult}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'about' && (
        <AboutModal t={t} onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'manual' && (
        <ManualModal lang={settings.lang} onClose={() => setActiveModal(null)} />
      )}
    </div>
  );
};

export default App;
