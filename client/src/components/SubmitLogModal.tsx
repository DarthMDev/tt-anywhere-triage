import { useRef, useState } from "react";
import { FileText, SearchCheck, Upload, X } from "lucide-react";
import {
  CLIENT_PLATFORMS,
  type ClientPlatform,
  type IngestResponse,
  type PreviewLogResponse,
} from "@tt-triage/shared";
import { ingestRawLog, previewRawLog } from "../lib/api.ts";
import { formatShortSha, PLATFORM_LABELS } from "../lib/format.ts";
import { StackTraceView } from "./StackTraceView.tsx";

interface SubmitLogModalProps {
  open: boolean;
  onClose: () => void;
  onIngested: (res: IngestResponse) => void;
}

export function SubmitLogModal({ open, onClose, onIngested }: SubmitLogModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rawLog, setRawLog] = useState("");
  const [clientVersion, setClientVersion] = useState("");
  const [platform, setPlatform] = useState<ClientPlatform | "">("");
  const [districtOrZone, setDistrictOrZone] = useState("");
  const [reporterTag, setReporterTag] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const [preview, setPreview] = useState<PreviewLogResponse | null>(null);
  const [busy, setBusy] = useState<"preview" | "ingest" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const readFile = async (file: File) => {
    const text = await file.text();
    setRawLog(text);
    setPreview(null);
    setError(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void readFile(file);
  };

  const handlePreview = async () => {
    if (!rawLog.trim()) {
      setError("Paste a traceback or ?log=1 dump, or drop a .log/.txt file first.");
      return;
    }
    setBusy("preview");
    setError(null);
    try {
      const result = await previewRawLog(rawLog);
      setPreview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse log");
    } finally {
      setBusy(null);
    }
  };

  const handleIngest = async () => {
    if (!rawLog.trim()) {
      setError("Paste a traceback or ?log=1 dump, or drop a .log/.txt file first.");
      return;
    }
    setBusy("ingest");
    setError(null);
    try {
      const res = await ingestRawLog({
        rawLog,
        clientVersion: clientVersion || undefined,
        platform: platform || undefined,
        districtOrZone: districtOrZone || undefined,
        reporterTag: reporterTag || undefined,
      });
      setRawLog("");
      setPreview(null);
      setClientVersion("");
      setPlatform("");
      setDistrictOrZone("");
      setReporterTag("");
      onIngested(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ingest report");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/70 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Submit / Parse Crash Log
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-md border border-dashed p-3 transition ${
              dragActive
                ? "border-sky-500 bg-sky-500/10"
                : "border-zinc-700 bg-zinc-900/40"
            }`}
          >
            <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
              <span>Paste a Python traceback, JS/WASM error, or ?log=1 dump</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-600"
              >
                <Upload className="h-3 w-3" />
                Load .log/.txt
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".log,.txt,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void readFile(f);
                }}
              />
            </div>
            <textarea
              rows={8}
              value={rawLog}
              onChange={(e) => {
                setRawLog(e.target.value);
                setPreview(null);
              }}
              placeholder={`Build: 0.14.2-a81c92f\nOS: iOS 18.2\nViewport: 390x844\nDistrict: DonaldsDock\nTraceback (most recent call last):\n  File "toontown/...", line 42, in ...`}
              className="w-full rounded border border-zinc-800 bg-zinc-950 p-2.5 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="space-y-1 text-xs text-zinc-400">
              <span>Platform override</span>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as ClientPlatform | "")}
                className="h-8 w-full rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
              >
                <option value="">Auto-detect</option>
                {CLIENT_PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {PLATFORM_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs text-zinc-400">
              <span>Build version</span>
              <input
                type="text"
                value={clientVersion}
                onChange={(e) => setClientVersion(e.target.value)}
                placeholder="auto or 0.14.3-..."
                className="h-8 w-full rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs text-zinc-400">
              <span>District / Zone</span>
              <input
                type="text"
                value={districtOrZone}
                onChange={(e) => setDistrictOrZone(e.target.value)}
                placeholder="e.g. DonaldsDock"
                className="h-8 w-full rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs text-zinc-400">
              <span>Reporter tag</span>
              <input
                type="text"
                value={reporterTag}
                onChange={(e) => setReporterTag(e.target.value)}
                placeholder="optional handle"
                className="h-8 w-full rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </label>
          </div>

          {error && (
            <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-3 rounded-md border border-zinc-800 bg-zinc-900/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100">{preview.title}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-sky-300">
                    {preview.culpritFrame}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono text-zinc-400">
                    fp:{formatShortSha(preview.fingerprint)}
                  </span>
                  <span className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 capitalize text-zinc-300">
                    {preview.severity}
                  </span>
                </div>
              </div>

              {(preview.detectedMetadata.platform ||
                preview.detectedMetadata.clientVersion ||
                preview.detectedMetadata.viewport ||
                preview.detectedMetadata.districtOrZone) && (
                <div className="flex flex-wrap gap-3 text-[11px] text-zinc-400">
                  {preview.detectedMetadata.platform && (
                    <span>Platform: {PLATFORM_LABELS[preview.detectedMetadata.platform]}</span>
                  )}
                  {preview.detectedMetadata.clientVersion && (
                    <span className="font-mono">
                      Build: {preview.detectedMetadata.clientVersion}
                    </span>
                  )}
                  {preview.detectedMetadata.viewport && (
                    <span className="font-mono">Viewport: {preview.detectedMetadata.viewport}</span>
                  )}
                  {preview.detectedMetadata.districtOrZone && (
                    <span>Zone: {preview.detectedMetadata.districtOrZone}</span>
                  )}
                </div>
              )}

              <StackTraceView
                frames={preview.parsedFrames}
                rawTraceback={preview.rawTraceback}
                consoleLogTail={preview.consoleLogTail}
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-800 bg-zinc-900/70 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-600"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handlePreview()}
            className="inline-flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700 disabled:opacity-50"
          >
            <SearchCheck className="h-3.5 w-3.5" />
            {busy === "preview" ? "Parsing..." : "Preview Parse"}
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleIngest()}
            className="inline-flex items-center gap-1.5 rounded bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {busy === "ingest" ? "Ingesting..." : "Ingest Report"}
          </button>
        </div>
      </div>
    </div>
  );
}
