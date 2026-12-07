import { KeyerAlgorithm } from './keyerEngine';
import { KOCH_RECOMMENDED_ORDER, wpmToParams } from './morseTable';

export type Language = 'zh' | 'en';
export type ThemeMode = 'dark' | 'light';
export type AudioInputMode = 'loopback' | 'mic';
export type SerialKeyPin = 'dtr' | 'rts' | 'both';

export interface KeyPreset {
  id: string;
  labelZh: string;
  labelEn: string;
  cwKeyCodeStr: string;
  cwKeyCode: number;
  leftPaddleCode: string;
  rightPaddleCode: string;
}

export const KEY_ADAPTER_PRESETS: KeyPreset[] = [
  {
    id: 'lakey-default',
    labelZh: 'Lakey 默认 (Enter / [ ])',
    labelEn: 'Lakey Default (Enter / [ ])',
    cwKeyCodeStr: 'Enter',
    cwKeyCode: 13,
    leftPaddleCode: 'BracketLeft',
    rightPaddleCode: 'BracketRight',
  },
  {
    id: 'vband-ctrl',
    labelZh: 'VBand 适配器 (左/右 Ctrl)',
    labelEn: 'VBand Adapter (L/R Ctrl)',
    cwKeyCodeStr: 'ControlLeft',
    cwKeyCode: 17,
    leftPaddleCode: 'ControlLeft',
    rightPaddleCode: 'ControlRight',
  },
  {
    id: 'vband-bracket',
    labelZh: 'VBand 适配器 ([ / ])',
    labelEn: 'VBand Adapter ([ / ])',
    cwKeyCodeStr: 'BracketLeft',
    cwKeyCode: 219,
    leftPaddleCode: 'BracketLeft',
    rightPaddleCode: 'BracketRight',
  },
  {
    id: 'lr-shift',
    labelZh: '左右 Shift 双桨',
    labelEn: 'Left / Right Shift',
    cwKeyCodeStr: 'ShiftLeft',
    cwKeyCode: 16,
    leftPaddleCode: 'ShiftLeft',
    rightPaddleCode: 'ShiftRight',
  },
  {
    id: 'zx-keys',
    labelZh: '键盘 Z / X 双桨',
    labelEn: 'Keyboard Z / X',
    cwKeyCodeStr: 'Space',
    cwKeyCode: 32,
    leftPaddleCode: 'KeyZ',
    rightPaddleCode: 'KeyX',
  },
  {
    id: 'arrows',
    labelZh: '左右方向键 (← / →)',
    labelEn: 'Arrow Keys (← / →)',
    cwKeyCodeStr: 'Enter',
    cwKeyCode: 13,
    leftPaddleCode: 'ArrowLeft',
    rightPaddleCode: 'ArrowRight',
  },
];

export function formatKeyCodeLabel(code: string): string {
  const map: Record<string, string> = {
    Enter: 'Enter',
    NumpadEnter: 'NumEnter',
    Space: 'Space',
    BracketLeft: '[',
    BracketRight: ']',
    ControlLeft: 'L-Ctrl',
    ControlRight: 'R-Ctrl',
    ShiftLeft: 'L-Shift',
    ShiftRight: 'R-Shift',
    AltLeft: 'L-Alt',
    AltRight: 'R-Alt',
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code || '—';
}

export interface HostNode {
  hostName: string;
  port: string;
}

export interface LakeySettings {
  lang: Language;
  theme: ThemeMode;

  // [CW]
  beepFreq: number;
  beepVol: number; // 0.0 - 1.0
  shortHit: number; // ms
  longHit: number; // ms
  hitDelay: number; // ms
  letterDelay: number; // ms
  wordDelay: number; // ms

  // [JOURNAL]
  sendJournalPeriod: number; // ms (default 27)
  sendIdleLimit: number; // ms (default 750)
  recvJournalPeriod: number; // ms (default 27)
  recvIdleLimit: number; // ms (default 750)
  recvAnalyzeSamples: number; // FFT size: 256, 512, 1024, 2048
  recvThreshold: number; // 0.0 - 1.0 (default 0.30)
  recvFreqStart: number; // Hz (default 850)
  recvFreqEnd: number; // Hz (default 1250)

  // [MAINPANEL]
  cwKeyCode: number; // Win32 / DOM keyCode (default 13 = Enter, for lakey.ini compat)
  cwKeyCodeStr: string; // DOM KeyboardEvent.code (e.g. 'Enter', 'ShiftLeft', 'ControlLeft')
  leftPaddleCode: string; // DOM KeyboardEvent.code for Left Paddle (default 'BracketLeft')
  rightPaddleCode: string; // DOM KeyboardEvent.code for Right Paddle (default 'BracketRight')
  keyerMode: KeyerAlgorithm; // 'classic' | 'iambicA' | 'iambicB' | 'bug'
  sendVolDb: number; // -80..0
  sendSpeedWpm: number; // 5..30
  specBrightnessDb: number; // -60..60
  noiseVolDb: number; // -80..0

  // [KOCH]
  kochChars: string;
  kochWordLen: number;

  // [NETWORK]
  networkEnabled: boolean;
  localPort: number;
  peerId: string;
  hosts: HostNode[];

  // [HWCTRL / Web Serial]
  extPortEnable: boolean;
  extPortAddr: string; // HEX e.g. '0378'
  openByte: string; // HEX e.g. 'FF'
  closeByte: string; // HEX e.g. '00'
  serialPin: SerialKeyPin;
  serialInvert: boolean;
  serialInputEnable: boolean; // Read CTS (straight/left) & DSR (right) via Web Serial
  serialInputInvert: boolean;
  serialInputBiasPower: boolean; // Hold DTR/RTS high to power passive key contacts when output keying disabled

  // Web audio input preference
  audioInputMode: AudioInputMode;
}

const STORAGE_KEY = 'lakey-web-settings-v2.2';

function generateDefaultPeerId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `LAKEY-${num}`;
}

export function createDefaultSettings(): LakeySettings {
  const wpms = wpmToParams(20);
  return {
    lang: 'zh',
    theme: 'dark',
    beepFreq: 1000,
    beepVol: 0.25,
    shortHit: wpms.di,
    longHit: wpms.dah,
    hitDelay: wpms.hdelay,
    letterDelay: wpms.ldelay,
    wordDelay: wpms.wdelay,

    sendJournalPeriod: 27,
    sendIdleLimit: 750,
    recvJournalPeriod: 27,
    recvIdleLimit: 750,
    recvAnalyzeSamples: 512,
    recvThreshold: 0.3,
    recvFreqStart: 850,
    recvFreqEnd: 1250,

    cwKeyCode: 13, // VK_RETURN (Enter)
    cwKeyCodeStr: 'Enter',
    leftPaddleCode: 'BracketLeft',
    rightPaddleCode: 'BracketRight',
    keyerMode: 'iambicB',
    sendVolDb: -6,
    sendSpeedWpm: 20,
    specBrightnessDb: 12,
    noiseVolDb: -12,

    kochChars: KOCH_RECOMMENDED_ORDER,
    kochWordLen: 5,

    networkEnabled: false,
    localPort: 3010,
    peerId: generateDefaultPeerId(),
    hosts: [],

    extPortEnable: false,
    extPortAddr: '0378',
    openByte: 'FF',
    closeByte: '00',
    serialPin: 'dtr',
    serialInvert: false,
    serialInputEnable: false,
    serialInputInvert: false,
    serialInputBiasPower: true,

    audioInputMode: 'loopback',
  };
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeSettings(raw: Partial<LakeySettings>, base?: LakeySettings): LakeySettings {
  const defaults = base ?? createDefaultSettings();
  const merged = { ...defaults, ...raw };

  const fStartRaw = Math.round(clampNum(merged.recvFreqStart, 100, 11900, defaults.recvFreqStart));
  const fEndRaw = Math.round(clampNum(merged.recvFreqEnd, 150, 12000, defaults.recvFreqEnd));
  const recvFreqStart = Math.min(fStartRaw, fEndRaw);
  const recvFreqEnd = Math.max(recvFreqStart + 50, Math.max(fStartRaw, fEndRaw));

  const validSamples = [256, 512, 1024, 2048];
  const recvAnalyzeSamples = validSamples.includes(merged.recvAnalyzeSamples)
    ? merged.recvAnalyzeSamples
    : defaults.recvAnalyzeSamples;

  return {
    lang: merged.lang === 'en' ? 'en' : 'zh',
    theme: merged.theme === 'light' ? 'light' : 'dark',

    beepFreq: clampNum(merged.beepFreq, 150, 3000, defaults.beepFreq),
    beepVol: clampNum(merged.beepVol, 0, 1, defaults.beepVol),
    shortHit: Math.round(clampNum(merged.shortHit, 10, 2000, defaults.shortHit)),
    longHit: Math.round(clampNum(merged.longHit, 20, 5000, defaults.longHit)),
    hitDelay: Math.round(clampNum(merged.hitDelay, 10, 2000, defaults.hitDelay)),
    letterDelay: Math.round(clampNum(merged.letterDelay, 20, 5000, defaults.letterDelay)),
    wordDelay: Math.round(clampNum(merged.wordDelay, 20, 5000, defaults.wordDelay)),

    sendJournalPeriod: Math.round(clampNum(merged.sendJournalPeriod, 5, 100, defaults.sendJournalPeriod)),
    sendIdleLimit: Math.round(clampNum(merged.sendIdleLimit, 100, 5000, defaults.sendIdleLimit)),
    recvJournalPeriod: Math.round(clampNum(merged.recvJournalPeriod, 5, 100, defaults.recvJournalPeriod)),
    recvIdleLimit: Math.round(clampNum(merged.recvIdleLimit, 100, 5000, defaults.recvIdleLimit)),
    recvAnalyzeSamples,
    recvThreshold: clampNum(merged.recvThreshold, 0.02, 1, defaults.recvThreshold),
    recvFreqStart,
    recvFreqEnd,

    cwKeyCode: Math.round(clampNum(merged.cwKeyCode, 1, 255, defaults.cwKeyCode)),
    cwKeyCodeStr:
      typeof merged.cwKeyCodeStr === 'string' && merged.cwKeyCodeStr.trim()
        ? merged.cwKeyCodeStr.trim()
        : defaults.cwKeyCodeStr,
    leftPaddleCode:
      typeof merged.leftPaddleCode === 'string' && merged.leftPaddleCode.trim()
        ? merged.leftPaddleCode.trim()
        : defaults.leftPaddleCode,
    rightPaddleCode:
      typeof merged.rightPaddleCode === 'string' && merged.rightPaddleCode.trim()
        ? merged.rightPaddleCode.trim()
        : defaults.rightPaddleCode,
    keyerMode:
      merged.keyerMode === 'classic' ||
      merged.keyerMode === 'iambicA' ||
      merged.keyerMode === 'iambicB' ||
      merged.keyerMode === 'bug'
        ? merged.keyerMode
        : defaults.keyerMode,
    sendVolDb: clampNum(merged.sendVolDb, -80, 0, defaults.sendVolDb),
    sendSpeedWpm: clampNum(merged.sendSpeedWpm, 5, 30, defaults.sendSpeedWpm),
    specBrightnessDb: clampNum(merged.specBrightnessDb, -60, 60, defaults.specBrightnessDb),
    noiseVolDb: clampNum(merged.noiseVolDb, -80, 0, defaults.noiseVolDb),

    kochChars: typeof merged.kochChars === 'string' && merged.kochChars.trim().length > 0
      ? merged.kochChars.toUpperCase()
      : defaults.kochChars,
    kochWordLen: Math.round(clampNum(merged.kochWordLen, 1, 20, defaults.kochWordLen)),

    networkEnabled: Boolean(merged.networkEnabled),
    localPort: Math.round(clampNum(merged.localPort, 1, 65534, defaults.localPort)),
    peerId: typeof merged.peerId === 'string' && merged.peerId.trim()
      ? merged.peerId.trim()
      : defaults.peerId,
    hosts: Array.isArray(merged.hosts)
      ? merged.hosts.filter((h) => h && typeof h.hostName === 'string' && h.hostName.trim())
      : defaults.hosts,

    extPortEnable: Boolean(merged.extPortEnable),
    extPortAddr: typeof merged.extPortAddr === 'string' && merged.extPortAddr ? merged.extPortAddr : '0378',
    openByte: typeof merged.openByte === 'string' && merged.openByte ? merged.openByte.slice(0, 2) : 'FF',
    closeByte: typeof merged.closeByte === 'string' && merged.closeByte ? merged.closeByte.slice(0, 2) : '00',
    serialPin: merged.serialPin === 'rts' || merged.serialPin === 'both' ? merged.serialPin : 'dtr',
    serialInvert: Boolean(merged.serialInvert),
    serialInputEnable: Boolean(merged.serialInputEnable),
    serialInputInvert: Boolean(merged.serialInputInvert),
    serialInputBiasPower:
      typeof merged.serialInputBiasPower === 'boolean' ? merged.serialInputBiasPower : true,

    audioInputMode: merged.audioInputMode === 'mic' ? 'mic' : 'loopback',
  };
}

export function loadSettings(): LakeySettings {
  const defaults = createDefaultSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LakeySettings>;
    return sanitizeSettings(parsed, defaults);
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: LakeySettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function exportSettingsToIni(s: LakeySettings): string {
  const lines = [
    '[CW]',
    `beepfreq=${s.beepFreq.toFixed(6)}`,
    `beepvol=${s.beepVol.toFixed(6)}`,
    `shorthit=${s.shortHit}`,
    `longhit=${s.longHit}`,
    `hitdelay=${s.hitDelay}`,
    `letterdelay=${s.letterDelay}`,
    `worddelay=${s.wordDelay}`,
    '[JOURNAL]',
    `sendperiod=${s.sendJournalPeriod}`,
    `sendidlelimit=${s.sendIdleLimit}`,
    `recvperiod=${s.recvJournalPeriod}`,
    `recvidlelimit=${s.recvIdleLimit}`,
    `recvanalyzesamples=${s.recvAnalyzeSamples}`,
    `recvthreshold=${s.recvThreshold.toFixed(6)}`,
    `recvfreqstart=${s.recvFreqStart}`,
    `recvfreqend=${s.recvFreqEnd}`,
    '[MAINPANEL]',
    `cwkeycode=${s.cwKeyCode}`,
    `cwkeycodestr=${s.cwKeyCodeStr}`,
    `leftpaddlecode=${s.leftPaddleCode}`,
    `rightpaddlecode=${s.rightPaddleCode}`,
    `keyermode=${s.keyerMode}`,
    `sendvol=${s.sendVolDb.toFixed(4)}`,
    `sendspeed=${s.sendSpeedWpm.toFixed(4)}`,
    `specbrightness=${s.specBrightnessDb.toFixed(4)}`,
    `noisevol=${s.noiseVolDb.toFixed(4)}`,
    `lang=${s.lang}`,
    `theme=${s.theme}`,
    '[KOCH]',
    `charlist=${s.kochChars}`,
    `koch_wordlen=${s.kochWordLen}`,
    '[HWCTRL]',
    `enableextport=${s.extPortEnable ? '00000001' : '00000000'}`,
    `extportaddr=${s.extPortAddr}`,
    `openbyte=${s.openByte}`,
    `closebyte=${s.closeByte}`,
    `serialpin=${s.serialPin}`,
    `serialinvert=${s.serialInvert ? '1' : '0'}`,
    '[NETWORK]',
    `nwenabled=${s.networkEnabled ? 1 : 0}`,
    `localport=${s.localPort}`,
    `peerid=${s.peerId}`,
    `hosts=${s.hosts.length}`,
    ...s.hosts.map((h, i) => `host${i + 1}=${h.hostName}:${h.port}`),
  ];
  return lines.join('\r\n') + '\r\n';
}

export function importSettingsFromIni(iniText: string, base: LakeySettings): LakeySettings {
  const next: LakeySettings = { ...base, hosts: [...base.hosts] };
  let section = '';
  const importedHosts: HostNode[] = [];
  let sawHosts = false;

  for (const rawLine of iniText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1).toUpperCase();
      continue;
    }
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const val = line.slice(eq + 1).trim();

    if (section === 'CW') {
      if (key === 'beepfreq') next.beepFreq = parseFloat(val) || next.beepFreq;
      if (key === 'beepvol') next.beepVol = Math.max(0, Math.min(1, parseFloat(val) || next.beepVol));
      if (key === 'shorthit') next.shortHit = parseInt(val, 10) || next.shortHit;
      if (key === 'longhit') next.longHit = parseInt(val, 10) || next.longHit;
      if (key === 'hitdelay') next.hitDelay = parseInt(val, 10) || next.hitDelay;
      if (key === 'letterdelay') next.letterDelay = parseInt(val, 10) || next.letterDelay;
      if (key === 'worddelay') next.wordDelay = parseInt(val, 10) || next.wordDelay;
    } else if (section === 'JOURNAL') {
      if (key === 'sendperiod') next.sendJournalPeriod = parseInt(val, 10) || next.sendJournalPeriod;
      if (key === 'sendidlelimit') next.sendIdleLimit = parseInt(val, 10) || next.sendIdleLimit;
      if (key === 'recvperiod') next.recvJournalPeriod = parseInt(val, 10) || next.recvJournalPeriod;
      if (key === 'recvidlelimit') next.recvIdleLimit = parseInt(val, 10) || next.recvIdleLimit;
      if (key === 'recvanalyzesamples') {
        const n = parseInt(val, 10);
        if ([128, 256, 512, 1024, 2048].includes(n)) next.recvAnalyzeSamples = n;
      }
      if (key === 'recvthreshold') next.recvThreshold = Math.max(0.01, Math.min(1, parseFloat(val) || next.recvThreshold));
      if (key === 'recvfreqstart') next.recvFreqStart = parseInt(val, 10) || next.recvFreqStart;
      if (key === 'recvfreqend') next.recvFreqEnd = parseInt(val, 10) || next.recvFreqEnd;
    } else if (section === 'MAINPANEL') {
      if (key === 'cwkeycode') next.cwKeyCode = parseInt(val, 10) || next.cwKeyCode;
      if (key === 'cwkeycodestr' && val) next.cwKeyCodeStr = val;
      if (key === 'leftpaddlecode' && val) next.leftPaddleCode = val;
      if (key === 'rightpaddlecode' && val) next.rightPaddleCode = val;
      if (
        key === 'keyermode' &&
        (val === 'classic' || val === 'iambicA' || val === 'iambicB' || val === 'bug')
      ) {
        next.keyerMode = val;
      }
      if (key === 'cw') {
        const parts = val.split(',');
        if (parts.length >= 5) {
          const parsedKey = parseInt(parts[4], 16);
          if (!Number.isNaN(parsedKey)) next.cwKeyCode = parsedKey;
        }
      }
      if (key === 'sendvol') {
        const parts = val.split(',');
        const v = parseFloat(parts.length >= 7 ? parts[6] : val);
        if (!Number.isNaN(v)) next.sendVolDb = Math.max(-80, Math.min(0, v));
      }
      if (key === 'sendspeed') {
        const parts = val.split(',');
        const v = parseFloat(parts.length >= 7 ? parts[6] : val);
        if (!Number.isNaN(v)) next.sendSpeedWpm = Math.max(5, Math.min(30, v));
      }
      if (key === 'specbrightness') {
        const parts = val.split(',');
        const v = parseFloat(parts.length >= 7 ? parts[6] : val);
        if (!Number.isNaN(v)) next.specBrightnessDb = Math.max(-60, Math.min(60, v));
      }
      if (key === 'noisevol') {
        const parts = val.split(',');
        const v = parseFloat(parts.length >= 7 ? parts[6] : val);
        if (!Number.isNaN(v)) next.noiseVolDb = Math.max(-80, Math.min(0, v));
      }
      if (key === 'lang' && (val === 'zh' || val === 'en')) next.lang = val;
      if (key === 'theme' && (val === 'dark' || val === 'light')) next.theme = val;
    } else if (section === 'KOCH') {
      if (key === 'charlist' && val.length >= 2) next.kochChars = val.toUpperCase();
      if (key === 'koch_wordlen') next.kochWordLen = Math.max(1, parseInt(val, 10) || next.kochWordLen);
    } else if (section === 'HWCTRL') {
      if (key === 'enableextport') next.extPortEnable = parseInt(val, 16) !== 0;
      if (key === 'extportaddr') next.extPortAddr = val.toUpperCase().slice(-4);
      if (key === 'openbyte') next.openByte = val.toUpperCase().slice(-2);
      if (key === 'closebyte') next.closeByte = val.toUpperCase().slice(-2);
      if (key === 'serialpin' && (val === 'dtr' || val === 'rts' || val === 'both')) next.serialPin = val;
      if (key === 'serialinvert') next.serialInvert = val === '1';
    } else if (section === 'NETWORK') {
      if (key === 'nwenabled') next.networkEnabled = val !== '0';
      if (key === 'localport') next.localPort = parseInt(val, 10) || next.localPort;
      if (key === 'peerid' && val) next.peerId = val;
      if (key === 'hosts') sawHosts = true;
      if (key.startsWith('host') && key !== 'hosts') {
        const colon = val.lastIndexOf(':');
        if (colon > 0) {
          importedHosts.push({ hostName: val.slice(0, colon), port: val.slice(colon + 1) });
        }
      }
    }
  }
  if (sawHosts) next.hosts = importedHosts;
  return sanitizeSettings(next, base);
}
