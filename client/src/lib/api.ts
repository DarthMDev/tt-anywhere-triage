import {
  IngestResponseSchema,
  IssueDetailResponseSchema,
  IssueListResponseSchema,
  IssueSummarySchema,
  PreviewLogResponseSchema,
  StatsResponseSchema,
  type ClientPlatform,
  type IngestResponse,
  type IssueDetailResponse,
  type IssueListResponse,
  type IssueStatus,
  type IssueSummary,
  type PreviewLogResponse,
  type StatsResponse,
  type UpdateIssueRequest,
} from "@tt-triage/shared";

export interface IssueQueryParams {
  status?: IssueStatus;
  platform?: ClientPlatform;
  clientVersion?: string;
  regressionOnly?: boolean;
  q?: string;
  sort?: "last_seen_at" | "occurrence_count";
  order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function fetchIssues(params: IssueQueryParams): Promise<IssueListResponse> {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.platform) qs.set("platform", params.platform);
  if (params.clientVersion) qs.set("clientVersion", params.clientVersion);
  if (params.regressionOnly) qs.set("regressionOnly", "true");
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.sort) qs.set("sort", params.sort);
  if (params.order) qs.set("order", params.order);
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));

  const data = await requestJson<unknown>(`/api/issues?${qs.toString()}`);
  return IssueListResponseSchema.parse(data);
}

export async function fetchStats(): Promise<StatsResponse> {
  const data = await requestJson<unknown>("/api/stats");
  return StatsResponseSchema.parse(data);
}

export async function fetchIssueDetail(id: string): Promise<IssueDetailResponse> {
  const data = await requestJson<unknown>(`/api/issues/${encodeURIComponent(id)}`);
  return IssueDetailResponseSchema.parse(data);
}

export async function updateIssue(
  id: string,
  payload: UpdateIssueRequest,
): Promise<IssueSummary> {
  const data = await requestJson<{ issue: unknown }>(`/api/issues/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return IssueSummarySchema.parse(data.issue);
}

export async function previewRawLog(rawLog: string): Promise<PreviewLogResponse> {
  const data = await requestJson<unknown>("/api/reports/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rawLog }),
  });
  return PreviewLogResponseSchema.parse(data);
}

export interface SubmitRawLogInput {
  rawLog: string;
  clientVersion?: string;
  platform?: ClientPlatform;
  districtOrZone?: string;
  reporterTag?: string;
}

export async function ingestRawLog(input: SubmitRawLogInput): Promise<IngestResponse> {
  const payload: Record<string, unknown> = { rawLog: input.rawLog };
  if (input.clientVersion?.trim()) payload.clientVersion = input.clientVersion.trim();
  if (input.platform) payload.platform = input.platform;
  if (input.districtOrZone?.trim()) payload.districtOrZone = input.districtOrZone.trim();
  if (input.reporterTag?.trim()) payload.reporterTag = input.reporterTag.trim();

  const data = await requestJson<unknown>("/api/reports/raw-log", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return IngestResponseSchema.parse(data);
}
