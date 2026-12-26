import { AlertOctagon, Activity, RotateCcw, Layers } from "lucide-react";
import type { StatsResponse } from "@tt-triage/shared";
import { PLATFORM_LABELS } from "../lib/format.ts";

interface KpiStripProps {
  stats: StatsResponse | null;
  regressionActive: boolean;
  onToggleRegressions: () => void;
}

export function KpiStrip({ stats, regressionActive, onToggleRegressions }: KpiStripProps) {
  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className="rounded-md border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>Open Issues</span>
          <Layers className="h-3.5 w-3.5 text-zinc-500" />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tabular-nums text-zinc-100">
            {stats ? stats.openIssuesCount : "-"}
          </span>
          {stats && stats.openCriticalCount > 0 && (
            <span className="text-xs font-medium text-rose-400 tabular-nums">
              {stats.openCriticalCount} critical
            </span>
          )}
        </div>
      </div>

      <div className="rounded-md border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>Reports (24h)</span>
          <Activity className="h-3.5 w-3.5 text-zinc-500" />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tabular-nums text-zinc-100">
            {stats ? stats.reports24h : "-"}
          </span>
          <span className="text-xs text-zinc-500">ingested</span>
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleRegressions}
        className={`rounded-md border p-4 text-left transition ${
          regressionActive
            ? "border-amber-500/50 bg-amber-500/10"
            : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700"
        }`}
      >
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>Regressions</span>
          <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span
            className={`text-2xl font-semibold tabular-nums ${
              stats && stats.regressionsCount > 0 ? "text-amber-300" : "text-zinc-100"
            }`}
          >
            {stats ? stats.regressionsCount : "-"}
          </span>
          <span className="text-xs text-zinc-500">
            {regressionActive ? "filtered" : "reopened"}
          </span>
        </div>
      </button>

      <div className="rounded-md border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>Top Failing Platform</span>
          <AlertOctagon className="h-3.5 w-3.5 text-zinc-500" />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="truncate text-lg font-semibold text-zinc-100">
            {stats?.topPlatform ? PLATFORM_LABELS[stats.topPlatform.platform] : "-"}
          </span>
          {stats?.topPlatform && (
            <span className="shrink-0 text-xs text-zinc-500 tabular-nums">
              {stats.topPlatform.count} events
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
