import { getMorseCode, getMorseElements } from './morseTable';
import { LakeySettings } from './settings';

export const MAX_KOCH_SAMPLE = 256;

/**
 * Exact port of InitKochSample() from src/LakeyMain.cpp
 */
export function generateKochSample(kochChars: string, wordLen: number, totalLen = MAX_KOCH_SAMPLE): string {
  const cleanChars = kochChars.trim();
  if (cleanChars.length === 0) return '';
  const safeWordLen = Math.max(1, wordLen);
  let out = '';
  for (let i = 0; i < totalLen; i++) {
    if ((i + 1) % (safeWordLen + 1) > 0) {
      const idx = Math.floor(Math.random() * cleanChars.length);
      out += cleanChars[idx];
    } else {
      out += ' ';
    }
  }
  return out;
}

/**
 * Exact port of ConvertKochPathname() from src/LakeyMain.cpp
 */
export function buildWaveFilename(src: string): string {
  let name = '';
  const maxLen = Math.min(src.length, 40);
  for (let i = 0; i < maxLen; i++) {
    const ch = src[i];
    name += /[a-zA-Z0-9]/.test(ch) ? ch : '_';
  }
  if (!name) name = 'lakey_cw';
  return `${name}.wav`;
}

/**
 * Generates a 16-bit mono PCM RIFF WAVE Blob matching CWaveFile + TextToWave (src/LaWaveFile.cpp & LakeyMain.cpp)
 * Uses 16000 Hz sample rate with 2.5ms raised-cosine edge ramp for crisp click-free CW playback on mobile & desktop.
 */
export function generateCwWavBlob(
  text: string,
  settings: LakeySettings,
  sampleRate = 16000
): Blob {
  const freq = Math.max(100, Math.min(4000, settings.beepFreq || 1000));
  const vol = Math.max(0.05, Math.min(1.0, settings.beepVol || 0.25));
  const shortSec = settings.shortHit / 1000;
  const longSec = settings.longHit / 1000;
  const hitDelaySec = settings.hitDelay / 1000;
  const letterDelaySec = settings.letterDelay / 1000;
  const wordDelaySec = settings.wordDelay / 1000;

  interface Segment {
    tone: boolean;
    samples: number;
  }

  const segments: Segment[] = [];
  let totalSamples = 0;

  const pushSeg = (tone: boolean, sec: number) => {
    const count = Math.max(0, Math.round(sec * sampleRate));
    if (count > 0) {
      segments.push({ tone, samples: count });
      totalSamples += count;
    }
  };

  // Lead-in silence (150ms) so media players don't clip the first character
  pushSeg(false, 0.15);

  for (let i = 0; i < text.length; i++) {
    const entry = getMorseCode(text[i]);
    if (entry.char !== '_') {
      const elements = getMorseElements(entry);
      for (const el of elements) {
        pushSeg(true, el === 'di' ? shortSec : longSec);
        pushSeg(false, hitDelaySec);
      }
      pushSeg(false, letterDelaySec);
    } else {
      pushSeg(false, wordDelaySec);
    }
  }

  // Trailing silence (200ms)
  pushSeg(false, 0.2);

  const dataByteLength = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF WAVE header (identical layout to CWaveFile)
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const pcm = new Int16Array(buffer, 44, totalSamples);
  const rampSamples = Math.max(8, Math.floor(sampleRate * 0.0025));
  const omega = (2 * Math.PI * freq) / sampleRate;
  let cursor = 0;

  for (const seg of segments) {
    if (!seg.tone) {
      cursor += seg.samples; // already zero-filled
      continue;
    }
    const len = seg.samples;
    const effRamp = Math.min(rampSamples, Math.floor(len / 3));
    for (let i = 0; i < len; i++) {
      let env = 1.0;
      if (i < effRamp) {
        env = 0.5 * (1 - Math.cos((Math.PI * i) / effRamp));
      } else if (i >= len - effRamp) {
        env = 0.5 * (1 - Math.cos((Math.PI * (len - 1 - i)) / effRamp));
      }
      const v = Math.sin(omega * i) * vol * env;
      pcm[cursor++] = Math.max(-32767, Math.min(32767, Math.round(v * 32767)));
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
