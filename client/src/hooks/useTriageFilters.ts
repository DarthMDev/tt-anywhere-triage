import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ClientPlatformSchema,
  IssueStatusSchema,
  type ClientPlatform,
  type IssueStatus,
} from "@tt-triage/shared";

export type SortField = "last_seen_at" | "occurrence_count";
export type SortOrder = "asc" | "desc";

export interface TriageFilters {
  status?: IssueStatus;
  platform?: ClientPlatform;
  clientVersion?: string;
  regressionOnly: boolean;
  q: string;
  sort: SortField;
  order: SortOrder;
  page: number;
  selectedIssueId: string | null;
}

export function useTriageFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters: TriageFilters = useMemo(() => {
    const rawStatus = searchParams.get("status");
    const statusParsed = rawStatus ? IssueStatusSchema.safeParse(rawStatus) : null;

    const rawPlatform = searchParams.get("platform");
    const platformParsed = rawPlatform ? ClientPlatformSchema.safeParse(rawPlatform) : null;

    const rawSort = searchParams.get("sort");
    const sort: SortField =
      rawSort === "occurrence_count" ? "occurrence_count" : "last_seen_at";

    const rawOrder = searchParams.get("order");
    const order: SortOrder = rawOrder === "asc" ? "asc" : "desc";

    const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

    return {
      status: statusParsed?.success ? statusParsed.data : undefined,
      platform: platformParsed?.success ? platformParsed.data : undefined,
      clientVersion: searchParams.get("version") || undefined,
      regressionOnly: searchParams.get("regression") === "1",
      q: searchParams.get("q") ?? "",
      sort,
      order,
      page,
      selectedIssueId: searchParams.get("issue") || null,
    };
  }, [searchParams]);

  const updateParams = useCallback(
    (patch: Record<string, string | null | undefined>, resetPage = true) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === undefined || v === "") {
              next.delete(k);
            } else {
              next.set(k, v);
            }
          }
          if (resetPage && !("page" in patch)) {
            next.delete("page");
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const resetFilters = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams();
        const issue = prev.get("issue");
        if (issue) next.set("issue", issue);
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  return { filters, updateParams, resetFilters };
}
