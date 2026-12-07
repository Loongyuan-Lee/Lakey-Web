/**
 * Radix-2 Cooley-Tukey FFT modeled after src/FFT.h (TFastFT)
 * Operates on power-of-2 PCM frames and computes single-sided magnitude spectrum.
 */
export class FastFT {
  public readonly size: number;
  private readonly log2Size: number;
  private readonly re: Float32Array;
  private readonly im: Float32Array;
  private readonly cosTable: Float32Array;
  private readonly sinTable: Float32Array;
  private readonly window: Float32Array;

  constructor(size: number) {
    // Ensure power of 2
    let p = 1;
    let log2 = 0;
    while (p < size) {
      p <<= 1;
      log2++;
    }
    this.size = p;
    this.log2Size = log2;
    this.re = new Float32Array(p);
    this.im = new Float32Array(p);
    this.cosTable = new Float32Array(p / 2);
    this.sinTable = new Float32Array(p / 2);
    this.window = new Float32Array(p);

    for (let i = 0; i < p / 2; i++) {
      const angle = (2 * Math.PI * i) / p;
      this.cosTable[i] = Math.cos(angle);
      this.sinTable[i] = Math.sin(angle);
    }
    // Mild Hann window to suppress spectral leakage while preserving sharp CW lines
    for (let i = 0; i < p; i++) {
      this.window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (p - 1)));
    }
  }

  /**
   * Computes single-sided magnitude spectrum (length = size / 2).
   * Output magnitudes are scaled to Lakey's 16-bit full-scale amplitude (0..32768)
   * where a full-scale sine wave produces ~32768 at its bin!
   */
  public computeMagnitudes(pcmFloat: Float32Array, offset: number, outMag: Float32Array): void {
    const n = this.size;
    const re = this.re;
    const im = this.im;
    const win = this.window;

    for (let i = 0; i < n; i++) {
      re[i] = (pcmFloat[offset + i] || 0) * win[i];
      im[i] = 0;
    }

    // Decimation-in-frequency radix-2 FFT matching TFastFT::fftCore
    let lmx = n;
    let step = 1;
    for (let lo = 0; lo < this.log2Size; lo++) {
      const lix = lmx;
      lmx >>= 1;
      for (let lm = 0; lm < lmx; lm++) {
        const idx = lm * step;
        const c = this.cosTable[idx];
        const s = this.sinTable[idx];
        for (let li = lix; li <= n; li += lix) {
          const j1 = li - lix + lm;
          const j2 = j1 + lmx;
          const t1 = re[j1] - re[j2];
          const t2 = im[j1] - im[j2];
          re[j1] += re[j2];
          im[j1] += im[j2];
          re[j2] = c * t1 + s * t2;
          im[j2] = c * t2 - s * t1;
        }
      }
      step <<= 1;
    }

    // Bit-reversal permutation
    let j = 0;
    const nv2 = n >> 1;
    const npm1 = n - 1;
    for (let i = 0; i < npm1; i++) {
      if (i < j) {
        const t1 = re[j];
        const t2 = im[j];
        re[j] = re[i];
        im[j] = im[i];
        re[i] = t1;
        im[i] = t2;
      }
      let k = nv2;
      while (k <= j) {
        j -= k;
        k >>= 1;
      }
      j += k;
    }

    // Coherent gain of Hann window is 0.5 -> multiply by 4 / N for single-sided amplitude, then * 32768
    const scale = (4 / n) * 32768;
    const half = n >> 1;
    for (let i = 0; i < half; i++) {
      const x = re[i];
      const y = im[i];
      outMag[i] = Math.sqrt(x * x + y * y) * scale;
    }
  }
}

/**
 * Rising-edge / peak waveform trigger sync matching CLaWaveCapture::GetSyncPos
 */
export function findWaveformSyncPos(pcmFloat: Float32Array, maxSearch: number): number {
  let step = 1;
  const limit = Math.min(maxSearch, pcmFloat.length - 1);
  let pos = 0;
  for (pos = 0; pos < limit && step > 0; pos++) {
    if (step === 1) {
      if (pcmFloat[pos] < pcmFloat[pos + 1]) {
        step = 2;
      }
    } else if (step === 2) {
      if (pcmFloat[pos] >= 0 && pcmFloat[pos] > pcmFloat[pos + 1]) {
        step = 0;
      }
    }
  }
  return pos;
}
