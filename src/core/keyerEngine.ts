export type KeyerAlgorithm = 'classic' | 'iambicA' | 'iambicB' | 'bug';

export interface KeyerTiming {
  shortHit: number;
  longHit: number;
  hitDelay: number;
}

function sleepCancelable(ms: number, isCanceled: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    if (ms <= 0 || isCanceled()) {
      resolve();
      return;
    }
    const start = performance.now();
    const tick = () => {
      if (isCanceled() || performance.now() - start >= ms) {
        resolve();
        return;
      }
      const rem = ms - (performance.now() - start);
      window.setTimeout(tick, Math.min(rem, 10));
    };
    window.setTimeout(tick, Math.min(ms, 10));
  });
}

/**
 * Multi-mode CW paddle keyer state machine supporting:
 * - classic: Lakey original single-paddle repeat keyer
 * - iambicA: Curtis Mode A (squeeze alternates di/dah, stops after current element if both released)
 * - iambicB: Curtis Mode B (squeeze alternates + finishes one extra opposite element upon release)
 * - bug:     Semi-automatic mechanical Bug emulation (auto timed di, manual hold dah)
 */
export class CwKeyerEngine {
  private mode: KeyerAlgorithm = 'iambicB';
  private diHeld = false;
  private dahHeld = false;
  private diLatch = false;
  private dahLatch = false;
  private squeezedDuringTone = false;
  private bugManualDahActive = false;

  private activeRunId = 0;
  private loopRunning = false;
  private inTonePhase = false;

  private getTiming: () => KeyerTiming;
  private onKeyDown: () => void;
  private onKeyUp: () => void;
  private isPaused: () => boolean;

  constructor(opts: {
    getTiming: () => KeyerTiming;
    onKeyDown: () => void;
    onKeyUp: () => void;
    isPaused: () => boolean;
  }) {
    this.getTiming = opts.getTiming;
    this.onKeyDown = opts.onKeyDown;
    this.onKeyUp = opts.onKeyUp;
    this.isPaused = opts.isPaused;
  }

  public setMode(mode: KeyerAlgorithm): void {
    if (this.mode !== mode) {
      this.stop();
      this.mode = mode;
    }
  }

  public setDiPaddle(down: boolean): void {
    const prev = this.diHeld;
    this.diHeld = down;

    if (this.mode === 'bug') {
      if (down && !prev) {
        this.diLatch = true;
        if (!this.bugManualDahActive) {
          void this.runLoop();
        }
      }
      return;
    }

    if (down && !prev) {
      this.diLatch = true;
      if (this.inTonePhase && this.dahHeld) {
        this.squeezedDuringTone = true;
      }
      void this.runLoop();
    } else if (!down && this.mode === 'iambicA' && !this.dahHeld && this.squeezedDuringTone) {
      // Curtis Mode A: if both paddles were squeezed and are now released, do not emit extra element
      this.diLatch = false;
      this.dahLatch = false;
    }
  }

  public setDahPaddle(down: boolean): void {
    const prev = this.dahHeld;
    this.dahHeld = down;

    if (this.mode === 'bug') {
      if (down && !prev) {
        if (!this.loopRunning && !this.isPaused()) {
          this.bugManualDahActive = true;
          this.onKeyDown();
        }
      } else if (!down && this.bugManualDahActive) {
        this.bugManualDahActive = false;
        this.onKeyUp();
        if (this.diHeld || this.diLatch) {
          void this.runLoop();
        }
      }
      return;
    }

    if (down && !prev) {
      this.dahLatch = true;
      if (this.inTonePhase && this.diHeld) {
        this.squeezedDuringTone = true;
      }
      void this.runLoop();
    } else if (!down && this.mode === 'iambicA' && !this.diHeld && this.squeezedDuringTone) {
      // Curtis Mode A: both released after squeeze -> clear trailing alternate latch
      this.diLatch = false;
      this.dahLatch = false;
    }
  }

  public resumeIfHeld(): void {
    if (this.isPaused()) return;
    if (this.mode === 'bug') {
      if (this.dahHeld && !this.loopRunning && !this.bugManualDahActive) {
        this.bugManualDahActive = true;
        this.onKeyDown();
      } else if (this.diHeld || this.diLatch) {
        void this.runLoop();
      }
      return;
    }
    if (this.diHeld || this.dahHeld || this.diLatch || this.dahLatch) {
      void this.runLoop();
    }
  }

  public stop(): void {
    this.activeRunId += 1;
    this.loopRunning = false;
    this.diHeld = false;
    this.dahHeld = false;
    this.diLatch = false;
    this.dahLatch = false;
    this.squeezedDuringTone = false;
    this.inTonePhase = false;
    if (this.bugManualDahActive) {
      this.bugManualDahActive = false;
    }
    this.onKeyUp();
  }

  private pickNextElement(last: 'di' | 'dah' | null): 'di' | 'dah' | null {
    if (this.mode === 'bug') {
      return this.diHeld || this.diLatch ? 'di' : null;
    }

    if (this.mode === 'classic') {
      if (this.diHeld && !this.dahHeld) return 'di';
      if (this.dahHeld && !this.diHeld) return 'dah';
      if (this.diHeld && this.dahHeld) {
        return last === 'di' ? 'dah' : 'di';
      }
      if (this.diLatch) return 'di';
      if (this.dahLatch) return 'dah';
      return null;
    }

    // Iambic A & Iambic B alternation + paddle memory
    const wantDi =
      this.diHeld ||
      this.diLatch ||
      (this.mode === 'iambicB' && last === 'dah' && this.squeezedDuringTone);
    const wantDah =
      this.dahHeld ||
      this.dahLatch ||
      (this.mode === 'iambicB' && last === 'di' && this.squeezedDuringTone);

    if (last === 'di') {
      if (wantDah) return 'dah';
      if (wantDi) return 'di';
      return null;
    }
    if (last === 'dah') {
      if (wantDi) return 'di';
      if (wantDah) return 'dah';
      return null;
    }
    // Starting from idle
    if (wantDi) return 'di';
    if (wantDah) return 'dah';
    return null;
  }

  private async runLoop(): Promise<void> {
    if (this.loopRunning || this.isPaused()) return;
    const runId = this.activeRunId;
    const isCanceled = () => this.activeRunId !== runId;
    this.loopRunning = true;

    let lastElement: 'di' | 'dah' | null = null;

    try {
      while (!isCanceled() && !this.isPaused()) {
        const next = this.pickNextElement(lastElement);
        if (!next) break;

        // Consume latch for chosen element and reset squeeze tracker for this new tone
        if (next === 'di') this.diLatch = false;
        else this.dahLatch = false;

        this.squeezedDuringTone = this.diHeld && this.dahHeld;
        this.inTonePhase = true;

        const timing = this.getTiming();
        const toneMs = next === 'di' ? timing.shortHit : timing.longHit;

        this.onKeyDown();
        await sleepCancelable(toneMs, isCanceled);
        this.inTonePhase = false;
        this.onKeyUp();

        if (isCanceled()) break;

        await sleepCancelable(timing.hitDelay, isCanceled);
        if (isCanceled()) break;

        lastElement = next;

        // In Bug mode, if dah paddle was pressed while dit finished, hand off seamlessly to manual dah
        if (this.mode === 'bug' && this.dahHeld && !this.diHeld && !this.isPaused()) {
          this.bugManualDahActive = true;
          this.onKeyDown();
          break;
        }
      }
    } finally {
      this.inTonePhase = false;
      this.squeezedDuringTone = false;
      if (this.activeRunId === runId) {
        this.loopRunning = false;
      }
    }
  }
}
