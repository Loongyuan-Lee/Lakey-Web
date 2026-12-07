import { ALL_MORSE_ENTRIES, MorseCodeEntry } from './morseTable';

interface MorseTreeNode {
  entry: MorseCodeEntry | null;
  di: MorseTreeNode | null;
  da: MorseTreeNode | null;
}

/**
 * Exact port of CMorseParser (src/MorseParser.cpp) + jitter filter from CLaJournalPanel (src/LaJournalPanel.cpp)
 */
export class MorseParser {
  private root: MorseTreeNode;
  private currNode: MorseTreeNode;
  private maxShortCount: number;
  private stateCount = 0;
  private step: 1 | 2 | 3 = 1;
  private onWorkOut: (entry: MorseCodeEntry | null) => void;

  // Jitter filter state (from CLaJournalPanel::Sample)
  private sampleDiv = 1;
  private filterStateCount = 0;
  private filterStep: 1 | 2 | 3 = 1;
  private onFilteredSample?: (state: 0 | 1) => void;

  constructor(
    maxShortCount: number,
    onWorkOut: (entry: MorseCodeEntry | null) => void,
    onFilteredSample?: (state: 0 | 1) => void
  ) {
    this.root = { entry: null, di: null, da: null };
    for (const item of ALL_MORSE_ENTRIES) {
      if (item.mask === 0) continue; // skip space
      this.addNode(this.root, item, (item.mask + 1) >> 1);
    }
    this.currNode = this.root;
    this.maxShortCount = Math.max(1, maxShortCount);
    this.onWorkOut = onWorkOut;
    this.onFilteredSample = onFilteredSample;
    this.setMaxShortCount(maxShortCount);
  }

  private addNode(node: MorseTreeNode, item: MorseCodeEntry, win: number): void {
    if (win === 0) {
      node.entry = item;
      return;
    }
    if ((item.code & win) !== 0) {
      if (!node.di) node.di = { entry: null, di: null, da: null };
      this.addNode(node.di, item, win >> 1);
    } else {
      if (!node.da) node.da = { entry: null, di: null, da: null };
      this.addNode(node.da, item, win >> 1);
    }
  }

  public setMaxShortCount(nCount: number): void {
    const safeCount = Math.max(1, Math.floor(nCount));
    this.sampleDiv = Math.max(1, Math.floor(safeCount / 3));
    this.maxShortCount = Math.max(1, Math.floor(safeCount / this.sampleDiv));
  }

  public reset(): void {
    this.currNode = this.root;
    this.stateCount = 0;
    this.step = 1;
    this.filterStateCount = 0;
    this.filterStep = 1;
  }

  /**
   * Mirrors CLaJournalPanel::Sample(int nState) jitter filter -> calls sampleParser + onFilteredSample
   */
  public sample(rawState: boolean | number): void {
    const nState: 0 | 1 = rawState ? 1 : 0;

    switch (this.filterStep) {
      case 1: {
        if (this.sampleDiv >= 3 && nState === 1) {
          this.filterStateCount = 1;
          this.filterStep = 2;
          return;
        }
        if (this.sampleDiv <= ++this.filterStateCount) {
          this.emitFiltered(nState);
          this.filterStateCount = 0;
        }
        break;
      }
      case 2: {
        ++this.filterStateCount;
        if (nState === 0) {
          this.filterStep = 3;
        } else if (this.sampleDiv <= this.filterStateCount) {
          this.emitFiltered(nState);
          this.filterStep = 1;
          this.filterStateCount = 0;
          break;
        }
        return;
      }
      case 3: {
        if (nState === 1) {
          if (this.sampleDiv <= ++this.filterStateCount) {
            this.emitFiltered(nState);
            this.filterStateCount = 0;
            this.filterStep = 1;
            break;
          } else {
            this.filterStep = 2;
          }
        } else {
          this.filterStateCount = 2;
          this.filterStep = 1;
        }
        return;
      }
    }
  }

  private emitFiltered(nState: 0 | 1): void {
    if (this.onFilteredSample) {
      this.onFilteredSample(nState);
    }
    this.sampleCore(nState);
  }

  /**
   * Exact port of CMorseParser::Sample(int nState)
   */
  private sampleCore(nState: 0 | 1): void {
    switch (this.step) {
      case 1: // wait for start of new letter
        if (nState === 1) {
          this.stateCount = 1;
          this.currNode = this.root;
          this.step = 2;
        }
        break;

      case 2: // key down duration counting
        if (nState === 0) {
          this.step = 3;
          if (this.stateCount > this.maxShortCount) {
            if (this.currNode.da) {
              this.currNode = this.currNode.da;
            } else {
              this.onWorkOut(this.currNode.entry);
              this.step = 1;
            }
          } else {
            if (this.currNode.di) {
              this.currNode = this.currNode.di;
            } else {
              this.onWorkOut(this.currNode.entry);
              this.step = 1;
            }
          }
          this.stateCount = 0;
        } else {
          ++this.stateCount;
        }
        break;

      case 3: // key up duration counting (inter-element vs inter-letter)
        if (nState === 1) {
          if (this.stateCount > this.maxShortCount) {
            if (this.currNode.entry) {
              this.onWorkOut(this.currNode.entry);
              this.currNode = this.root;
            }
          }
          this.stateCount = 1;
          this.step = 2;
        } else {
          if (++this.stateCount > this.maxShortCount) {
            if (this.currNode.entry) {
              this.onWorkOut(this.currNode.entry);
              this.step = 1;
            } else if (
              (!this.currNode.di && !this.currNode.da) ||
              this.stateCount > 1.5 * this.maxShortCount
            ) {
              this.onWorkOut(null);
              this.step = 1;
            }
          }
        }
        break;
    }
  }
}
