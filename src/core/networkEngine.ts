import Peer, { DataConnection } from 'peerjs';
import { HostNode } from './settings';

export interface NetworkKeyFrame {
  type: 'key';
  state: 0 | 1;
  from: string;
  ts: number;
}

export interface NetworkStatus {
  active: boolean;
  localPeerId: string;
  peerReady: boolean;
  connectedPeers: string[];
  error: string | null;
}

/**
 * Web-native port of CLaNetwork (src/LaNetwork.cpp):
 * 1) Local same-browser multi-tab QSO via BroadcastChannel('lakey-cw-' + localPort)
 * 2) Cross-internet serverless P2P QSO via WebRTC DataChannels (PeerJS)
 *    with auto-discovery of incoming remote peers (matching Lakey v1.1.0015!)
 */
export class LakeyNetworkEngine {
  private bc: BroadcastChannel | null = null;
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private myPeerId = '';
  private localPort = 3010;
  private active = false;
  private peerReady = false;
  private lastError: string | null = null;

  private onKeyFrame: ((state: 0 | 1, from: string) => void) | null = null;
  private onStatusChange: ((status: NetworkStatus) => void) | null = null;
  private onPeerDiscovered: ((peerId: string) => void) | null = null;

  public setCallbacks(cbs: {
    onKeyFrame: (state: 0 | 1, from: string) => void;
    onStatusChange: (status: NetworkStatus) => void;
    onPeerDiscovered?: (peerId: string) => void;
  }): void {
    this.onKeyFrame = cbs.onKeyFrame;
    this.onStatusChange = cbs.onStatusChange;
    this.onPeerDiscovered = cbs.onPeerDiscovered || null;
  }

  public getStatus(): NetworkStatus {
    return {
      active: this.active,
      localPeerId: this.myPeerId,
      peerReady: this.peerReady,
      connectedPeers: Array.from(this.connections.keys()),
      error: this.lastError,
    };
  }

  private emitStatus(): void {
    this.onStatusChange?.(this.getStatus());
  }

  public startup(localPort: number, peerId: string, hosts: HostNode[]): void {
    this.shutdown();
    this.active = true;
    this.localPort = localPort;
    this.myPeerId = peerId.trim() || `LAKEY-${Math.floor(1000 + Math.random() * 9000)}`;
    this.lastError = null;
    this.peerReady = false;

    // 1. Local multi-tab BroadcastChannel (zero latency, works completely offline)
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.bc = new BroadcastChannel(`lakey-cw-${this.localPort}`);
        this.bc.onmessage = (ev: MessageEvent<NetworkKeyFrame>) => {
          const msg = ev.data;
          if (msg && msg.type === 'key' && msg.from !== this.myPeerId) {
            this.onKeyFrame?.(msg.state, msg.from);
          }
        };
      } catch {
        this.bc = null;
      }
    }

    // 2. Internet P2P via PeerJS WebRTC DataChannel
    try {
      const safeId = this.myPeerId.replace(/[^a-zA-Z0-9_-]/g, '-');
      this.peer = new Peer(safeId, { debug: 0 });

      this.peer.on('open', (id) => {
        this.myPeerId = id;
        this.peerReady = true;
        this.lastError = null;
        this.emitStatus();

        // Auto-connect to configured hosts
        for (const h of hosts) {
          const remoteId = h.hostName.trim();
          if (remoteId && remoteId !== this.myPeerId) {
            this.connectToPeer(remoteId);
          }
        }
      });

      this.peer.on('connection', (conn) => {
        this.attachConnection(conn, true);
      });

      this.peer.on('error', (err) => {
        this.lastError = err.message || String(err);
        this.emitStatus();
      });

      this.peer.on('disconnected', () => {
        this.peerReady = false;
        this.emitStatus();
      });
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
    }

    this.emitStatus();
  }

  public connectToPeer(remoteId: string): void {
    if (!this.peer || !this.peerReady || !remoteId || remoteId === this.myPeerId) return;
    if (this.connections.has(remoteId)) return;
    try {
      const conn = this.peer.connect(remoteId, { reliable: false });
      this.attachConnection(conn, false);
    } catch {
      // Ignore connection initiation errors
    }
  }

  private attachConnection(conn: DataConnection, incoming: boolean): void {
    conn.on('open', () => {
      this.connections.set(conn.peer, conn);
      if (incoming) {
        this.onPeerDiscovered?.(conn.peer);
      }
      this.emitStatus();
    });

    conn.on('data', (raw) => {
      const msg = raw as NetworkKeyFrame;
      if (msg && msg.type === 'key') {
        this.onKeyFrame?.(msg.state, msg.from || conn.peer);
      }
    });

    conn.on('close', () => {
      this.connections.delete(conn.peer);
      this.onKeyFrame?.(0, conn.peer); // ensure tone stops on disconnect (like NM_EXIT)
      this.emitStatus();
    });

    conn.on('error', () => {
      this.connections.delete(conn.peer);
      this.emitStatus();
    });
  }

  public sendKeyState(down: boolean): void {
    if (!this.active) return;
    const frame: NetworkKeyFrame = {
      type: 'key',
      state: down ? 1 : 0,
      from: this.myPeerId,
      ts: performance.now(),
    };

    if (this.bc) {
      try {
        this.bc.postMessage(frame);
      } catch {
        // ignore
      }
    }

    for (const conn of this.connections.values()) {
      if (conn.open) {
        try {
          conn.send(frame);
        } catch {
          // ignore
        }
      }
    }
  }

  public shutdown(): void {
    this.active = false;
    this.peerReady = false;
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.emitStatus();
  }
}
