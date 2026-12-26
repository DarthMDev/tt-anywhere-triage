import { useCallback, useEffect, useState } from "react";
import type {
  IssueDetailResponse,
  IssueListResponse,
  IssueSummary,
  StatsResponse,
  WsEvent,
} from "@tt-triage/shared";
import { fetchIssueDetail, fetchIssues, fetchStats } from "../lib/api.ts";
import type { TriageFilters } from "./useTriageFilters.ts";

export function useIssues(filters: TriageFilters) {
  const [list, setList] = useState<IssueListResponse>({
    items: [],
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detail, setDetail] = useState<IssueDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchIssues({
        status: filters.status,
        platform: filters.platform,
        clientVersion: filters.clientVersion,
        regressionOnly: filters.regressionOnly,
        q: filters.q,
        sort: filters.sort,
        order: filters.order,
        page: filters.page,
        limit: 25,
      });
      setList(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load issues");
    } finally {
      setLoading(false);
    }
  }, [
    filters.status,
    filters.platform,
    filters.clientVersion,
    filters.regressionOnly,
    filters.q,
    filters.sort,
    filters.order,
    filters.page,
  ]);

  const loadStats = useCallback(async () => {
    try {
      const data = await fetchStats();
      setStats(data);
    } catch {
      // keep previous stats if transient failure
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const data = await fetchIssueDetail(id);
      setDetail(data);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Failed to load issue details");
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  useEffect(() => {
    if (!filters.selectedIssueId) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    void loadDetail(filters.selectedIssueId);
  }, [filters.selectedIssueId, loadDetail]);

  const applyIssuePatch = useCallback((updated: IssueSummary) => {
    setList((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
    }));
    setDetail((prev) => (prev && prev.issue.id === updated.id ? { ...prev, issue: updated } : prev));
  }, []);

  const handleWsEvent = useCallback(
    (event: WsEvent) => {
      if (event.type === "ISSUE_UPDATED") {
        applyIssuePatch(event.payload.issue);
        void loadStats();
        void loadList();
        return;
      }

      if (event.type === "REPORT_INGESTED" || event.type === "REGRESSION_DETECTED") {
        const issueId = event.payload.issue.id;
        setHighlightedId(issueId);
        window.setTimeout(() => {
          setHighlightedId((prev) => (prev === issueId ? null : prev));
        }, 2500);

        void loadStats();
        void loadList();
        if (filters.selectedIssueId === issueId) {
          void loadDetail(issueId);
        }
      }
    },
    [applyIssuePatch, filters.selectedIssueId, loadDetail, loadList, loadStats],
  );

  return {
    list,
    stats,
    loading,
    error,
    detail,
    detailLoading,
    detailError,
    highlightedId,
    reloadAll: useCallback(() => {
      void loadList();
      void loadStats();
      if (filters.selectedIssueId) void loadDetail(filters.selectedIssueId);
    }, [filters.selectedIssueId, loadDetail, loadList, loadStats]),
    applyIssuePatch,
    handleWsEvent,
  };
}
