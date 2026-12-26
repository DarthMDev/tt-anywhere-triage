import { ChevronLeft, ChevronRight, ExternalLink, RotateCcw } from "lucide-react";
import type { ClientPlatform, IssueSeverity, IssueStatus, IssueSummary } from "@tt-triage/shared";
import { formatRelativeTime, PLATFORM_LABELS, STATUS_LABELS } from "../lib/format.ts";
import { PlatformIcon } from "./PlatformIcon.tsx";

interface IssueTableProps {
  items: IssueSummary[];
  total: number;
  page: number;
  totalPages: number;
  loading: boolean;
  error: string | null;
  selectedIssueId: string | null;
  highlightedId: string | null;
  onSelectIssue: (id: string) => void;
  onPageChange: (page: number) => void;
}

const STATUS_STYLES: Record<IssueStatus, string> = {
  open: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  investigating: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  fixed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  ignored: "border-zinc-700 bg-zinc-800/60 text-zinc-400",
};

const SEVERITY_DOT: Record<IssueSeverity, string> = {
  critical: "bg-rose-500",
  high: "bg-orange-400",
  medium: "bg-amber-400",
  low: "bg-zinc-500",
};

const PLATFORM_ORDER: ClientPlatform[] = [
  "ios_safari",
  "android_webview",
  "desktop_electron",
  "web_browser",
  "unknown",
];

export function IssueTable({
  items,
  total,
  page,
  totalPages,
  loading,
  error,
  selectedIssueId,
  highlightedId,
  onSelectIssue,
  onPageChange,
}: IssueTableProps) {
  if (error) {
    return (
      <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
        {error}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-900/40">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-800 bg-zinc-900/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              <th className="w-32 px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Issue &amp; Culprit Frame</th>
              <th className="w-36 px-4 py-2.5">Platforms</th>
              <th className="w-24 px-4 py-2.5 text-right">Events</th>
              <th className="w-28 px-4 py-2.5 text-right">Last Seen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80">
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-xs text-zinc-500">
                  Loading issues...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-xs text-zinc-500">
                  No crash issues match the current filters.
                </td>
              </tr>
            ) : (
              items.map((issue) => {
                const selected = issue.id === selectedIssueId;
                const highlighted = issue.id === highlightedId;
                const activePlatforms = PLATFORM_ORDER.filter(
                  (p) => issue.platformCounts[p] > 0,
                );

                return (
                  <tr
                    key={issue.id}
                    onClick={() => onSelectIssue(issue.id)}
                    className={`cursor-pointer transition ${
                      highlighted
                        ? "bg-amber-500/10"
                        : selected
                          ? "bg-zinc-800/70"
                          : "hover:bg-zinc-900/90"
                    }`}
                  >
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-col items-start gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-[11px] font-medium ${STATUS_STYLES[issue.status]}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${SEVERITY_DOT[issue.severity]}`}
                            title={`Severity: ${issue.severity}`}
                          />
                          {STATUS_LABELS[issue.status]}
                        </span>
                        {issue.isRegression && (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                            <RotateCcw className="h-2.5 w-2.5" />
                            Regression
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="min-w-[300px] max-w-[560px] px-4 py-3 align-top">
                      <div className="flex items-start gap-2">
                        <span className="line-clamp-1 font-medium text-zinc-100">
                          {issue.title}
                        </span>
                        {issue.linkedPrUrl && (
                          <a
                            href={issue.linkedPrUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="mt-0.5 shrink-0 text-zinc-500 hover:text-sky-400"
                            title="Open linked PR"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="mt-1 truncate font-mono text-xs text-zinc-400">
                        {issue.culpritFrame}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activePlatforms.map((platform) => (
                          <span
                            key={platform}
                            title={`${PLATFORM_LABELS[platform]}: ${issue.platformCounts[platform]}`}
                            className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[11px] tabular-nums text-zinc-400"
                          >
                            <PlatformIcon platform={platform} className="h-3 w-3" />
                            {issue.platformCounts[platform]}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right align-top font-mono text-sm font-medium tabular-nums text-zinc-200">
                      {issue.occurrenceCount}
                    </td>

                    <td
                      className="px-4 py-3 text-right align-top text-xs tabular-nums text-zinc-400"
                      title={new Date(issue.lastSeenAt).toLocaleString()}
                    >
                      {formatRelativeTime(issue.lastSeenAt)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-900/60 px-4 py-2.5 text-xs text-zinc-400">
        <span className="tabular-nums">
          {total} {total === 1 ? "issue" : "issues"}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-300 transition hover:border-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <span className="tabular-nums text-zinc-400">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs text-zinc-300 transition hover:border-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
