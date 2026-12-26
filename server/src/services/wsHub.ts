import type { WebSocket } from "ws";
import { WsEventSchema, type WsEvent } from "@tt-triage/shared";

interface TrackedSocket {
  socket: WebSocket;
  isAlive: boolean;
}

const HEARTBEAT_INTERVAL_MS = 30_000;

export class WsHub {
  private readonly clients = new Set<TrackedSocket>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  startHeartbeat(): void {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        if (!client.isAlive) {
          this.clients.delete(client);
          client.socket.terminate();
          continue;
        }
        client.isAlive = false;
        try {
          client.socket.ping();
        } catch {
          this.clients.delete(client);
          client.socket.terminate();
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref?.();
  }

  register(socket: WebSocket): void {
    const tracked: TrackedSocket = { socket, isAlive: true };
    this.clients.add(tracked);
    this.startHeartbeat();

    socket.on("pong", () => {
      tracked.isAlive = true;
    });

    const cleanup = () => {
      this.clients.delete(tracked);
    };

    socket.on("close", cleanup);
    socket.on("error", cleanup);
  }

  broadcast(event: WsEvent): void {
    const validated = WsEventSchema.parse(event);
    const serialized = JSON.stringify(validated);
    for (const client of this.clients) {
      if (client.socket.readyState === 1 /* WebSocket.OPEN */) {
        try {
          client.socket.send(serialized);
        } catch {
          this.clients.delete(client);
          client.socket.terminate();
        }
      }
    }
  }

  get clientCount(): number {
    return this.clients.size;
  }

  close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of this.clients) {
      try {
        client.socket.close(1001, "Server shutting down");
      } catch {
        client.socket.terminate();
      }
    }
    this.clients.clear();
  }
}
