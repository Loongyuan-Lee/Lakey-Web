export interface MorseCodeEntry {
  char: string;
  /** Bitfield: 1 = di (.), 0 = dah (-), read from highest set bit of mask down to bit 0 */
  code: number;
  mask: number;
  /** Display pattern like ".-" or "" for space */
  pattern: string;
  /** Default Win32 / DOM key mapping */
  keyCode: number;
  /** Standard PARIS word length ratio (STD_WORD_LEN = 46) */
  stdWordLen: number;
}

export interface WpmParams {
  wpm: number;
  di: number;
  dah: number;
  hdelay: number;
  ldelay: number;
  wdelay: number;
}

// PARIS: .--. .- .-. .. ... => 46 units in LakeySetting.h
export const STD_WORD_LEN = 46;

export function calcStdWordLen(morseCode: number, mask: number): number {
  if (mask === 0) return 0;
  let s = 2; // word space - hit space
  let code = morseCode;
  let m = mask;
  do {
    if ((0x01 & code) !== 0) {
      s += 2; // di + hit space
    } else {
      s += 4; // dah + hit space
    }
    code >>= 1;
    m >>= 1;
  } while ((0x01 & m) !== 0);
  return s / STD_WORD_LEN;
}

export function wpmToParams(wpm: number): WpmParams {
  const safeWpm = Math.max(1, Math.min(99, wpm));
  const di = Math.max(10, Math.floor((60 * 1000) / (safeWpm * STD_WORD_LEN)));
  return {
    wpm: safeWpm,
    di,
    dah: di * 3,
    hdelay: di,
    ldelay: di * 3,
    wdelay: di * 3,
  };
}

export function paramsToWpm(params: Omit<WpmParams, 'wpm'>): number {
  let calc =
    10 * params.di +
    4 * params.dah +
    9 * params.hdelay +
    4 * params.ldelay +
    1 * params.wdelay;
  if (calc <= 0) calc = 1;
  let wpm = Math.floor((60 * 1000 + calc / 2) / calc);
  if (wpm > 99) wpm = 99;
  if (wpm < 1) wpm = 1;
  return wpm;
}

function makePattern(code: number, mask: number): string {
  if (mask === 0) return '';
  let win = mask + 1;
  let out = '';
  while ((win >>= 1) > 0) {
    out += (win & code) !== 0 ? '.' : '-';
  }
  return out;
}

function entry(char: string, code: number, mask: number, keyCode: number): MorseCodeEntry {
  return {
    char,
    code,
    mask,
    pattern: makePattern(code, mask),
    keyCode,
    stdWordLen: calcStdWordLen(code, mask),
  };
}

/**
 * Exact 42 entries matching LakeySetting.cpp (7 columns x 6 rows in column-major order)
 */
export const MORSE_TABLE: MorseCodeEntry[] = [
  entry('A', 0x0002, 0x0003, 65),
  entry('B', 0x0007, 0x000f, 66),
  entry('C', 0x0005, 0x000f, 67),
  entry('D', 0x0003, 0x0007, 68),
  entry('E', 0x0001, 0x0001, 69),
  entry('F', 0x000d, 0x000f, 70),
  entry('G', 0x0001, 0x0007, 71),
  entry('H', 0x000f, 0x000f, 72),
  entry('I', 0x0003, 0x0003, 73),
  entry('J', 0x0008, 0x000f, 74),
  entry('K', 0x0002, 0x0007, 75),
  entry('L', 0x000b, 0x000f, 76),
  entry('M', 0x0000, 0x0003, 77),
  entry('N', 0x0001, 0x0003, 78),
  entry('O', 0x0000, 0x0007, 79),
  entry('P', 0x0009, 0x000f, 80),
  entry('Q', 0x0002, 0x000f, 81),
  entry('R', 0x0005, 0x0007, 82),
  entry('S', 0x0007, 0x0007, 83),
  entry('T', 0x0000, 0x0001, 84),
  entry('U', 0x0006, 0x0007, 85),
  entry('V', 0x000e, 0x000f, 86),
  entry('W', 0x0004, 0x0007, 87),
  entry('X', 0x0006, 0x000f, 88),
  entry('Y', 0x0004, 0x000f, 89),
  entry('Z', 0x0003, 0x000f, 90),

  entry('1', 0x0010, 0x001f, 49),
  entry('2', 0x0018, 0x001f, 50),
  entry('3', 0x001c, 0x001f, 51),
  entry('4', 0x001e, 0x001f, 52),
  entry('5', 0x001f, 0x001f, 53),
  entry('6', 0x000f, 0x001f, 54),
  entry('7', 0x0007, 0x001f, 55),
  entry('8', 0x0003, 0x001f, 56),
  entry('9', 0x0001, 0x001f, 57),
  entry('0', 0x0000, 0x001f, 48),

  entry('?', 0x0033, 0x003f, 191),
  entry('/', 0x000d, 0x001f, 111),
  entry('(', 0x0012, 0x003f, 0),
  entry('-', 0x001e, 0x003f, 109),
  entry('.', 0x002a, 0x003f, 110),
  entry('_', 0x0000, 0x0000, 32),
];

// Extra entry for comma (used in Koch default charset: KMRSUAPTLOWI.NJEF0Y,VG5/Q9ZH38B?427C1D6X)
export const EXTRA_MORSE_ENTRIES: MorseCodeEntry[] = [
  entry(',', 0x000c, 0x003f, 188), // --..-- (001100)
];

export const ALL_MORSE_ENTRIES: MorseCodeEntry[] = [
  ...MORSE_TABLE,
  ...EXTRA_MORSE_ENTRIES,
];

export const SPACE_MORSE_ENTRY = MORSE_TABLE[MORSE_TABLE.length - 1];

export function getMorseCode(ch: string): MorseCodeEntry {
  const upper = ch.toUpperCase();
  if (upper === ')') {
    return MORSE_TABLE.find((m) => m.char === '(') || SPACE_MORSE_ENTRY;
  }
  const found = ALL_MORSE_ENTRIES.find((m) => m.char === upper);
  return found ?? SPACE_MORSE_ENTRY;
}

export function getMorseElements(entryItem: MorseCodeEntry): Array<'di' | 'dah'> {
  if (entryItem.mask === 0) return [];
  const res: Array<'di' | 'dah'> = [];
  let win = entryItem.mask + 1;
  while ((win >>= 1) > 0) {
    res.push((win & entryItem.code) !== 0 ? 'di' : 'dah');
  }
  return res;
}

export const KOCH_RECOMMENDED_ORDER = 'KMRSUAPTLOWI.NJEF0Y,VG5/Q9ZH38B?427C1D6X';
