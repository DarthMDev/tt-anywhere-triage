import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { ParsedFrame } from "@tt-triage/shared";

interface StackTraceViewProps {
  frames: ParsedFrame[];
  rawTraceback: string;
  consoleLogTail?: string | null;
  markdownCopyText?: string;
}

type TraceTab = "frames" | "raw" | "console";

export function StackTraceView({
  frames,
  rawTraceback,
  consoleLogTail,
  markdownCopyText,
}: StackTraceViewProps) {
  const [tab, setTab] = useState<TraceTab>("frames");
  const [gameOnly, setGameOnly] = useState(false);
  const [copied, setCopied] = useState<"raw" | "md" | null>(null);

  const hasGameFrames = frames.some((f) => f.is_game_code);
  const displayedFrames =
    gameOnly && hasGameFrames ? frames.filter((f) => f.is_game_code) : frames;

  const copyText = async (text: string, mode: "raw" | "md") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(mode);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      // clipboard API unavailable
    }
  };

  return (
    <div className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-950">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/70 px-3 py-2">
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab("frames")}
            className={`rounded px-2 py-1 text-xs font-medium transition ${
              tab === "frames" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Parsed Frames ({frames.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("raw")}
            className={`rounded px-2 py-1 text-xs font-medium transition ${
              tab === "raw" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Raw Traceback
          </button>
          {consoleLogTail !== undefined && (
            <button
              type="button"
              onClick={() => setTab("console")}
              className={`rounded px-2 py-1 text-xs font-medium transition ${
                tab === "console"
                  ? "bg-zinc-800 text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              ?log=1 Console
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {tab === "frames" && hasGameFrames && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
              <input
                type="checkbox"
                checked={gameOnly}
                onChange={(e) => setGameOnly(e.target.checked)}
                className="h-3 w-3 rounded border-zinc-700 bg-zinc-900 accent-sky-500"
              />
              Game frames only
            </label>
          )}

          {markdownCopyText && (
            <button
              type="button"
              onClick={() => void copyText(markdownCopyText, "md")}
              className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-600 hover:text-zinc-100"
            >
              {copied === "md" ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  Copied MD
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy MD
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => void copyText(rawTraceback, "raw")}
            className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-600 hover:text-zinc-100"
          >
            {copied === "raw" ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy Raw
              </>
            )}
          </button>
        </div>
      </div>

      {tab === "frames" && (
        <div className="divide-y divide-zinc-800/70">
          {displayedFrames.length === 0 ? (
            <div className="p-4 font-mono text-xs text-zinc-400 whitespace-pre-wrap">
              No structured stack frames extracted.
              {"\n\n"}
              {rawTraceback}
            </div>
          ) : (
            displayedFrames.map((frame, idx) => (
              <div
                key={`${frame.file}:${frame.line ?? 0}:${frame.func}:${idx}`}
                className={`border-l-2 px-3 py-2 font-mono text-xs ${
                  frame.is_game_code
                    ? "border-l-sky-400 bg-sky-500/5 text-zinc-100"
                    : "border-l-zinc-800 bg-zinc-950 text-zinc-500"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 truncate">
                    <span className={frame.is_game_code ? "text-sky-300" : "text-zinc-400"}>
                      {frame.file}
                    </span>
                    {frame.line !== null && (
                      <span className="text-zinc-500">:{frame.line}</span>
                    )}
                    <span className="mx-1.5 text-zinc-600">in</span>
                    <span className={frame.is_game_code ? "font-semibold text-zinc-100" : "text-zinc-400"}>
                      {frame.func}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-sans font-medium ${
                      frame.is_game_code
                        ? "bg-sky-500/15 text-sky-300"
                        : "bg-zinc-900 text-zinc-500"
                    }`}
                  >
                    {frame.is_game_code ? "game" : "engine"}
                  </span>
                </div>
                {frame.code && (
                  <div
                    className={`mt-1.5 overflow-x-auto rounded px-2 py-1 ${
                      frame.is_game_code
                        ? "bg-zinc-900/90 text-zinc-200"
                        : "bg-zinc-900/40 text-zinc-500"
                    }`}
                  >
                    {frame.code}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "raw" && (
        <pre className="max-h-96 overflow-auto p-3 font-mono text-xs leading-relaxed text-zinc-300">
          {rawTraceback}
        </pre>
      )}

      {tab === "console" && (
        <pre className="max-h-96 overflow-auto p-3 font-mono text-xs leading-relaxed text-zinc-300">
          {consoleLogTail || "No ?log=1 console tail attached to this occurrence."}
        </pre>
      )}
    </div>
  );
}
