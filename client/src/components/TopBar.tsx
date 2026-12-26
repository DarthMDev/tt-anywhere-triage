import { Bug, Pause, Play, Upload } from "lucide-react";
import type { WsConnectionStatus } from "../hooks/useWebSocket.ts";

interface TopBarProps {
  wsStatus: WsConnectionStatus;
  paused: boolean;
  bufferedCount: number;
  onTogglePause: () => void;
  onFlushBuffer: () => void;
  onOpenSubmitModal: () => void;
}

export function TopBar({
  wsStatus,
  paused,
  bufferedCount,
  onTogglePause,
  onFlushBuffer,
  onOpenSubmitModal,
}: TopBarProps) {
  const statusMeta =
    wsStatus === "live"
      ? { dot: "bg-emerald-500", text: "text-emerald-400", label: "Live" }
      : wsStatus === "connecting"
        ? { dot: "bg-zinc-400", text: "text-zinc-400", label: "Connecting" }
        : { dot: "bg-amber-500 animate-pulse", text: "text-amber-400", label: "Reconnecting..." };

  return (
    <header className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-100">
            <Bug className="h-4 w-4" />
          </div>
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="truncate text-sm font-semibold tracking-tight text-zinc-100">
              Toontown: Anywhere
            </h1>
            <span className="hidden text-xs text-zinc-500 sm:inline">/ Crash Triage</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center gap-2 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium"
            title={`WebSocket stream: ${statusMeta.label}`}
          >
            <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
            <span className={statusMeta.text}>{statusMeta.label}</span>
          </div>

          {paused && bufferedCount > 0 && (
            <button
              type="button"
              onClick={onFlushBuffer}
              className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20"
            >
              {bufferedCount} queued - Apply
            </button>
          )}

          <button
            type="button"
            onClick={onTogglePause}
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition ${
              paused
                ? "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
            }`}
            title={paused ? "Resume live table updates" : "Pause live updates while triaging"}
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{paused ? "Resume" : "Pause Live"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSubmitModal}
            className="inline-flex items-center gap-1.5 rounded bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Submit / Parse Log</span>
          </button>
        </div>
      </div>
    </header>
  );
}
