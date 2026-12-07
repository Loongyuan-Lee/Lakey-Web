import { SerialKeyPin } from './settings';

interface WebSerialPort {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  setSignals(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<WebSerialPort>;
  };
}

/**
 * Modern browser equivalent of CLaHwControl (src/LaHwControl.cpp):
 * Uses Web Serial API to key external CW transceivers via DTR / RTS pins!
 */
export class LakeySerialEngine {
  private port: WebSerialPort | null = null;
  private connected = false;
  private pin: SerialKeyPin = 'dtr';
  private invert = false;

  public static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public setConfig(pin: SerialKeyPin, invert: boolean): void {
    this.pin = pin;
    this.invert = invert;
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
      await this.setKeyDown(false);
      return true;
    } catch {
      this.port = null;
      this.connected = false;
      return false;
    }
  }

  public async disconnect(): Promise<void> {
    if (this.port) {
      try {
        await this.setKeyDown(false);
        await this.port.close();
      } catch {
        // ignore
      }
      this.port = null;
    }
    this.connected = false;
  }

  public async setKeyDown(down: boolean): Promise<void> {
    if (!this.port || !this.connected) return;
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
}
