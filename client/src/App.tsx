import { useState } from "react";
import { FilterBar } from "./components/FilterBar.tsx";
import { IssueDetailDrawer } from "./components/IssueDetailDrawer.tsx";
import { IssueTable } from "./components/IssueTable.tsx";
import { KpiStrip } from "./components/KpiStrip.tsx";
import { SubmitLogModal } from "./components/SubmitLogModal.tsx";
import { TopBar } from "./components/TopBar.tsx";
import { useIssues } from "./hooks/useIssues.ts";
import { useTriageFilters } from "./hooks/useTriageFilters.ts";
import { useWebSocket } from "./hooks/useWebSocket.ts";

export default function App() {
  const { filters, updateParams, resetFilters } = useTriageFilters();
  const [paused, setPaused] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);

  const {
    list,
    stats,
    loading,
    error,
    detail,
    detailLoading,
    detailError,
    highlightedId,
    reloadAll,
    applyIssuePatch,
    handleWsEvent,
  } = useIssues(filters);

  const { status: wsStatus, bufferedCount, flushBuffer } = useWebSocket(paused, handleWsEvent);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <TopBar
        wsStatus={wsStatus}
        paused={paused}
        bufferedCount={bufferedCount}
        onTogglePause={() => setPaused((p) => !p)}
        onFlushBuffer={flushBuffer}
        onOpenSubmitModal={() => setSubmitOpen(true)}
      />

      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-5 sm:px-6">
        <KpiStrip
          stats={stats}
          regressionActive={filters.regressionOnly}
          onToggleRegressions={() =>
            updateParams({ regression: filters.regressionOnly ? null : "1" })
          }
        />

        <FilterBar
          filters={filters}
          clientVersions={stats?.clientVersions ?? []}
          onChange={(patch) => updateParams(patch)}
          onReset={resetFilters}
        />

        <IssueTable
          items={list.items}
          total={list.total}
          page={list.page}
          totalPages={list.totalPages}
          loading={loading}
          error={error}
          selectedIssueId={filters.selectedIssueId}
          highlightedId={highlightedId}
          onSelectIssue={(id) => updateParams({ issue: id }, false)}
          onPageChange={(page) => updateParams({ page: String(page) }, false)}
        />
      </main>

      <IssueDetailDrawer
        open={Boolean(filters.selectedIssueId)}
        detail={detail}
        loading={detailLoading}
        error={detailError}
        onClose={() => updateParams({ issue: null }, false)}
        onUpdated={(updated) => {
          applyIssuePatch(updated);
          reloadAll();
        }}
      />

      <SubmitLogModal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        onIngested={(res) => {
          setSubmitOpen(false);
          updateParams({ issue: res.issue.id }, false);
          reloadAll();
        }}
      />
    </div>
  );
}
