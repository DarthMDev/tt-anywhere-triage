import { useCallback, useEffect, useRef, useState } from "react";
import { WsEventSchema, type WsEvent } from "@tt-triage/shared";

export type WsConnectionStatus = "connecting" | "live" | "reconnecting";

const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30_000;

export function useWebSocket(paused: boolean, onEvent: (event: WsEvent) => void) {
  const [status, setStatus] = useState<WsConnectionStatus>("connecting");
  const [bufferedCount, setBufferedCount] = useState(0);

  const onEventRef = useRef(onEvent);
  const pausedRef = useRef(paused);
  const bufferRef = useRef<WsEvent[]>([]);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const flushBuffer = useCallback(() => {
    const queued = bufferRef.current;
    if (queued.length === 0) return;
    bufferRef.current = [];
    setBufferedCount(0);
    for (const ev of queued) {
      onEventRef.current(ev);
    }
  }, []);

  useEffect(() => {
    if (!paused) {
      flushBuffer();
    }
  }, [paused, flushBuffer]);

  useEffect(() => {
    let unmounted = false;
    let attempt = 0;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (unmounted) return;
      setStatus(attempt === 0 ? "connecting" : "reconnecting");

      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const url = `${proto}//${window.location.host}/ws`;

      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (unmounted) return;
        attempt = 0;
        setStatus("live");
      };

      ws.onmessage = (msg) => {
        if (unmounted || typeof msg.data !== "string") return;
        try {
          const parsed = WsEventSchema.safeParse(JSON.parse(msg.data));
          if (!parsed.success) return;
          if (pausedRef.current) {
            bufferRef.current.push(parsed.data);
            setBufferedCount(bufferRef.current.length);
          } else {
            onEventRef.current(parsed.data);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        scheduleReconnect();
      };

      ws.onerror = () => {
        // onclose will handle scheduling reconnect
      };
    };

    const scheduleReconnect = () => {
      if (unmounted) return;
      setStatus("reconnecting");
      const exp = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt);
      const jitter = Math.floor(Math.random() * 400);
      attempt += 1;
      reconnectTimer = window.setTimeout(connect, exp + jitter);
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  return { status, bufferedCount, flushBuffer };
}
