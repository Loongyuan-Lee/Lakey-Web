import { SerialKeyPin } from './settings';

interface WebSerialInputSignals {
  clearToSend?: boolean;
  dataSetReady?: boolean;
  dataCarrierDetect?: boolean;
  ringIndicator?: boolean;
}

interface WebSerialPort {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  setSignals(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  getSignals(): Promise<WebSerialInputSignals>;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<WebSerialPort>;
  };
}

export interface SerialInputState {
  left: boolean; // CTS (straight key or left paddle)
  right: boolean; // DSR (right paddle)
}

/**
 * Modern browser equivalent of CLaHwControl (src/LaHwControl.cpp) + Serial Key Input:
 * 1) Output keying: drives USB-Serial DTR / RTS pins to key external CW transceivers
 * 2) Input keying: polls USB-Serial CTS (straight/left) & DSR (right) for physical CW keys & paddles
 */
export class LakeySerialEngine {
  private port: WebSerialPort | null = null;
  private connected = false;
  private pin: SerialKeyPin = 'dtr';
  private invert = false;

  // Input polling configuration
  private inputEnabled = false;
  private inputInvert = false;
  private inputBiasPower = true;
  private outputEnabled = false;
  private pollingActive = false;
  private pollTimer: number | null = null;
  private lastLeft = false;
  private lastRight = false;
  private onInputChange: ((state: SerialInputState) => void) | null = null;

  public static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public setOnInputChange(cb: (state: SerialInputState) => void): void {
    this.onInputChange = cb;
  }

  public setConfig(opts: {
    outputEnabled: boolean;
    pin: SerialKeyPin;
    invert: boolean;
    inputEnabled: boolean;
    inputInvert: boolean;
    inputBiasPower: boolean;
  }): void {
    this.outputEnabled = opts.outputEnabled;
    this.pin = opts.pin;
    this.invert = opts.invert;
    this.inputEnabled = opts.inputEnabled;
    this.inputInvert = opts.inputInvert;
    this.inputBiasPower = opts.inputBiasPower;

    if (this.connected) {
      void this.applyIdleBias();
      if (this.inputEnabled) {
        this.startPolling();
      } else {
        this.stopPolling();
      }
    }
  }

  public async connect(): Promise<boolean> {
    const nav = navigator as NavigatorWithSerial;
    if (!nav.serial) return false;
    try {
      await this.disconnect();
      const port = await nav.serial.requestPort();
      await port.open({ baudRate: 9600 });
      this.port = port;
      this.connected = true;
      await this.applyIdleBias();
      if (this.inputEnabled) {
        this.startPolling();
      }
      return true;
    } catch {
      this.port = null;
      this.connected = false;
      return false;
    }
  }

  public async disconnect(): Promise<void> {
    this.stopPolling();
    if (this.port) {
      try {
        await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
        await this.port.close();
      } catch {
        // ignore
      }
      this.port = null;
    }
    this.connected = false;
  }

  private async applyIdleBias(): Promise<void> {
    if (!this.port || !this.connected) return;
    if (this.outputEnabled) {
      await this.setKeyDown(false);
    } else if (this.inputEnabled && this.inputBiasPower) {
      // Hold DTR & RTS high so passive mechanical key contacts connected to CTS/DSR get logic bias
      try {
        await this.port.setSignals({ dataTerminalReady: true, requestToSend: true });
      } catch {
        // ignore
      }
    }
  }

  public async setKeyDown(down: boolean): Promise<void> {
    if (!this.port || !this.connected || !this.outputEnabled) return;
    const level = this.invert ? !down : down;
    const signals: { dataTerminalReady?: boolean; requestToSend?: boolean } = {};
    if (this.pin === 'dtr' || this.pin === 'both') {
      signals.dataTerminalReady = level;
    }
    if (this.pin === 'rts' || this.pin === 'both') {
      signals.requestToSend = level;
    }
    try {
      await this.port.setSignals(signals);
    } catch {
      // ignore transient serial write error
    }
  }

  private startPolling(): void {
    if (this.pollingActive || !this.port || !this.connected) return;
    this.pollingActive = true;
    this.lastLeft = false;
    this.lastRight = false;

    const pollOnce = async () => {
      if (!this.pollingActive || !this.port || !this.connected) return;
      try {
        const sig = await this.port.getSignals();
        const rawLeft = Boolean(sig.clearToSend);
        const rawRight = Boolean(sig.dataSetReady);
        const left = this.inputInvert ? !rawLeft : rawLeft;
        const right = this.inputInvert ? !rawRight : rawRight;

        if (left !== this.lastLeft || right !== this.lastRight) {
          this.lastLeft = left;
          this.lastRight = right;
          this.onInputChange?.({ left, right });
        }
      } catch {
        // Port disconnected or transient read error
        this.stopPolling();
        return;
      }
      if (this.pollingActive) {
        this.pollTimer = window.setTimeout(() => void pollOnce(), 3);
      }
    };

    void pollOnce();
  }

  private stopPolling(): void {
    this.pollingActive = false;
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.lastLeft || this.lastRight) {
      this.lastLeft = false;
      this.lastRight = false;
      this.onInputChange?.({ left: false, right: false });
    }
  }
}
