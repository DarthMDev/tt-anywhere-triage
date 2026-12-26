import { useEffect, useState } from "react";
import { Check, ExternalLink, RotateCcw, Save, X } from "lucide-react";
import {
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  type IssueDetailResponse,
  type IssueSeverity,
  type IssueStatus,
  type IssueSummary,
} from "@tt-triage/shared";
import { updateIssue } from "../lib/api.ts";
import {
  buildGithubMarkdown,
  formatRelativeTime,
  formatShortSha,
  PLATFORM_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from "../lib/format.ts";
import { PlatformIcon } from "./PlatformIcon.tsx";
import { StackTraceView } from "./StackTraceView.tsx";

interface IssueDetailDrawerProps {
  open: boolean;
  detail: IssueDetailResponse | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onUpdated: (issue: IssueSummary) => void;
}

export function IssueDetailDrawer({
  open,
  detail,
  loading,
  error,
  onClose,
  onUpdated,
}: IssueDetailDrawerProps) {
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [status, setStatus] = useState<IssueStatus>("open");
  const [severity, setSeverity] = useState<IssueSeverity>("medium");
  const [linkedPrUrl, setLinkedPrUrl] = useState("");
  const [triageNotes, setTriageNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!detail) return;
    setStatus(detail.issue.status);
    setSeverity(detail.issue.severity);
    setLinkedPrUrl(detail.issue.linkedPrUrl ?? "");
    setTriageNotes(detail.issue.triageNotes ?? "");
    setSelectedReportId((prev) =>
      prev && detail.reports.some((r) => r.id === prev) ? prev : detail.reports[0]?.id ?? null,
    );
  }, [detail]);

  useEffect(() => {
    setSaveFeedback(null);
  }, [detail?.issue.id]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeReport =
    detail?.reports.find((r) => r.id === selectedReportId) ?? detail?.reports[0];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const updated = await updateIssue(detail.issue.id, {
        status,
        severity,
        linkedPrUrl: linkedPrUrl.trim() || null,
        triageNotes: triageNotes.trim() || null,
      });
      onUpdated(updated);
      setSaveFeedback({ kind: "ok", text: "Saved" });
      window.setTimeout(() => setSaveFeedback(null), 2000);
    } catch (err) {
      setSaveFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Failed to save changes",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative flex h-full w-full max-w-3xl flex-col border-l border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 bg-zinc-900/70 px-5 py-4">
          <div className="min-w-0">
            {detail ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-zinc-400">
                    {detail.issue.exceptionType}
                  </span>
                  <span
                    className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
                    title={detail.issue.fingerprint}
                  >
                    fp:{formatShortSha(detail.issue.fingerprint)}
                  </span>
                  {detail.issue.isRegression && (
                    <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      <RotateCcw className="h-2.5 w-2.5" />
                      Regression
                      {detail.issue.lastFixedVersion
                        ? ` (fixed in ${detail.issue.lastFixedVersion})`
                        : ""}
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 text-base font-semibold leading-snug text-zinc-100">
                  {detail.issue.title}
                </h2>
                <div className="mt-1 font-mono text-xs text-sky-300">
                  {detail.issue.culpritFrame}
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-zinc-400 tabular-nums">
                  <span>
                    {detail.issue.occurrenceCount}{" "}
                    {detail.issue.occurrenceCount === 1 ? "event" : "events"}
                  </span>
                  <span>First seen {formatRelativeTime(detail.issue.firstSeenAt)}</span>
                  <span>Last seen {formatRelativeTime(detail.issue.lastSeenAt)}</span>
                </div>
              </>
            ) : (
              <h2 className="text-sm font-medium text-zinc-300">
                {loading ? "Loading issue..." : "Issue Details"}
              </h2>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {error && (
            <div className="rounded border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {loading && !detail && (
            <div className="py-12 text-center text-xs text-zinc-500">Loading crash details...</div>
          )}

          {detail && (
            <>
              <form
                onSubmit={(e) => void handleSave(e)}
                className="space-y-3 rounded-md border border-zinc-800 bg-zinc-900/50 p-4"
              >
                <div className="text-xs font-medium text-zinc-300">Triage</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Status</span>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as IssueStatus)}
                      className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                    >
                      {ISSUE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Severity</span>
                    <select
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                      className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                    >
                      {ISSUE_SEVERITIES.map((s) => (
                        <option key={s} value={s}>
                          {SEVERITY_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1 text-xs text-zinc-400">
                  <span>Linked GitHub PR / Commit URL</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={linkedPrUrl}
                      onChange={(e) => setLinkedPrUrl(e.target.value)}
                      placeholder="https://github.com/org/repo/pull/123"
                      className="h-8 flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                    />
                    {linkedPrUrl.trim() && (
                      <a
                        href={linkedPrUrl.trim()}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-sky-400"
                        title="Open link"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </label>

                <label className="block space-y-1 text-xs text-zinc-400">
                  <span>Triage &amp; Reproduction Notes</span>
                  <textarea
                    rows={3}
                    value={triageNotes}
                    onChange={(e) => setTriageNotes(e.target.value)}
                    placeholder="Root cause notes, reproduction steps, or workaround..."
                    className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                  />
                </label>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="text-xs">
                    {saveFeedback?.kind === "ok" && (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <Check className="h-3.5 w-3.5" />
                        {saveFeedback.text}
                      </span>
                    )}
                    {saveFeedback?.kind === "err" && (
                      <span className="text-rose-400">{saveFeedback.text}</span>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>

              {activeReport && (
                <section className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                      Occurrence Inspector
                    </h3>
                    <select
                      value={activeReport.id}
                      onChange={(e) => setSelectedReportId(e.target.value)}
                      className="h-7 max-w-full rounded border border-zinc-800 bg-zinc-900 px-2 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
                    >
                      {detail.reports.map((r) => (
                        <option key={r.id} value={r.id}>
                          {formatRelativeTime(r.createdAt)} · {PLATFORM_LABELS[r.platform]} ·{" "}
                          {r.clientVersion}
                          {r.reporterTag ? ` (${r.reporterTag})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-md border border-zinc-800 bg-zinc-900/40 p-3 text-xs sm:grid-cols-3">
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">Platform</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-zinc-200">
                        <PlatformIcon platform={activeReport.platform} />
                        {PLATFORM_LABELS[activeReport.platform]}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">OS</div>
                      <div className="mt-0.5 truncate text-zinc-200">{activeReport.osInfo}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">Browser</div>
                      <div className="mt-0.5 truncate text-zinc-200">{activeReport.browserInfo}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">Viewport</div>
                      <div className="mt-0.5 font-mono text-zinc-200">{activeReport.viewport}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">Build</div>
                      <div className="mt-0.5 font-mono text-zinc-200">
                        {activeReport.clientVersion}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-zinc-500">Zone / Reporter</div>
                      <div className="mt-0.5 truncate text-zinc-200">
                        {activeReport.districtOrZone ?? "-"}
                        {activeReport.reporterTag ? ` · ${activeReport.reporterTag}` : ""}
                      </div>
                    </div>
                  </div>

                  <StackTraceView
                    frames={activeReport.parsedFrames}
                    rawTraceback={activeReport.rawTraceback}
                    consoleLogTail={activeReport.consoleLogTail}
                    markdownCopyText={buildGithubMarkdown(detail.issue, activeReport)}
                  />
                </section>
              )}

              <section className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Environment Matrix
                </h3>
                <div className="overflow-x-auto rounded-md border border-zinc-800 bg-zinc-900/40">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-zinc-900/80 text-[10px] uppercase tracking-wider text-zinc-500">
                        <th className="px-3 py-2">Platform</th>
                        <th className="px-3 py-2">OS / Browser</th>
                        <th className="px-3 py-2">Viewport</th>
                        <th className="px-3 py-2">Build</th>
                        <th className="px-3 py-2 text-right">Count</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70">
                      {detail.environments.map((env, idx) => (
                        <tr
                          key={`${env.platform}-${env.osInfo}-${env.viewport}-${env.clientVersion}-${idx}`}
                          className="text-zinc-300"
                        >
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <PlatformIcon platform={env.platform} className="h-3 w-3" />
                              {PLATFORM_LABELS[env.platform]}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            {env.osInfo} · <span className="text-zinc-400">{env.browserInfo}</span>
                          </td>
                          <td className="px-3 py-2 font-mono text-zinc-400">{env.viewport}</td>
                          <td className="px-3 py-2 font-mono text-zinc-400">
                            {env.clientVersion}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-200">
                            {env.count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
