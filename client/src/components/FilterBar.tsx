import { useEffect, useState } from "react";
import { RotateCcw, Search, X } from "lucide-react";
import type { ClientPlatform, IssueStatus } from "@tt-triage/shared";
import type { SortField, TriageFilters } from "../hooks/useTriageFilters.ts";
import { PLATFORM_LABELS, STATUS_LABELS } from "../lib/format.ts";

interface FilterBarProps {
  filters: TriageFilters;
  clientVersions: string[];
  onChange: (patch: Record<string, string | null | undefined>) => void;
  onReset: () => void;
}

const STATUS_TABS: Array<{ value: IssueStatus | undefined; label: string }> = [
  { value: undefined, label: "All" },
  { value: "open", label: STATUS_LABELS.open },
  { value: "investigating", label: STATUS_LABELS.investigating },
  { value: "fixed", label: STATUS_LABELS.fixed },
  { value: "ignored", label: STATUS_LABELS.ignored },
];

const PLATFORM_PILLS: ClientPlatform[] = [
  "ios_safari",
  "android_webview",
  "desktop_electron",
  "web_browser",
];

export function FilterBar({ filters, clientVersions, onChange, onReset }: FilterBarProps) {
  const [searchInput, setSearchInput] = useState(filters.q);

  useEffect(() => {
    setSearchInput(filters.q);
  }, [filters.q]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchInput !== filters.q) {
        onChange({ q: searchInput.trim() || null });
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, filters.q, onChange]);

  const hasActiveFilters = Boolean(
    filters.status || filters.platform || filters.clientVersion || filters.regressionOnly || filters.q,
  );

  return (
    <div className="space-y-3 rounded-md border border-zinc-800 bg-zinc-900/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 rounded bg-zinc-950 p-1 border border-zinc-800">
          {STATUS_TABS.map((tab) => {
            const active = filters.status === tab.value;
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => onChange({ status: tab.value ?? null })}
                className={`rounded px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-zinc-800 text-zinc-100"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title, frame, traceback..."
              className="h-8 w-56 rounded border border-zinc-800 bg-zinc-950 pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none sm:w-64"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  onChange({ q: null });
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={filters.clientVersion ?? ""}
            onChange={(e) => onChange({ version: e.target.value || null })}
            aria-label="Filter by build version"
            className="h-8 rounded border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
          >
            <option value="">All builds</option>
            {clientVersions.map((ver) => (
              <option key={ver} value={ver}>
                {ver}
              </option>
            ))}
          </select>

          <select
            value={filters.sort}
            onChange={(e) => onChange({ sort: e.target.value as SortField })}
            aria-label="Sort issues"
            className="h-8 rounded border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
          >
            <option value="last_seen_at">Sort: Last Seen</option>
            <option value="occurrence_count">Sort: Occurrences</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {PLATFORM_PILLS.map((platform) => {
            const active = filters.platform === platform;
            return (
              <button
                key={platform}
                type="button"
                onClick={() => onChange({ platform: active ? null : platform })}
                className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                  active
                    ? "border-sky-500/50 bg-sky-500/15 text-sky-300"
                    : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                {PLATFORM_LABELS[platform]}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onChange({ regression: filters.regressionOnly ? null : "1" })}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition ${
              filters.regressionOnly
                ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            Regressions only
          </button>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs text-zinc-400 underline-offset-2 hover:text-zinc-200 hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
