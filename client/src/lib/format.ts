import type {
  ClientPlatform,
  CrashReportItem,
  IssueSeverity,
  IssueStatus,
  IssueSummary,
} from "@tt-triage/shared";

export const PLATFORM_LABELS: Record<ClientPlatform, string> = {
  ios_safari: "iOS Safari",
  android_webview: "Android WebView",
  desktop_electron: "Desktop Electron",
  web_browser: "Web",
  unknown: "Unknown",
};

export const STATUS_LABELS: Record<IssueStatus, string> = {
  open: "Open",
  investigating: "Investigating",
  fixed: "Fixed",
  ignored: "Ignored",
};

export const SEVERITY_LABELS: Record<IssueSeverity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(iso).toISOString().slice(0, 10);
}

export function formatShortSha(fp: string): string {
  return fp.slice(0, 10);
}

export function buildGithubMarkdown(issue: IssueSummary, report?: CrashReportItem): string {
  const lines = [
    `### ${issue.title}`,
    "",
    `- **Status:** ${STATUS_LABELS[issue.status]}${issue.isRegression ? " (Regression)" : ""}`,
    `- **Severity:** ${SEVERITY_LABELS[issue.severity]}`,
    `- **Culprit:** \`${issue.culpritFrame}\``,
    `- **Fingerprint:** \`${issue.fingerprint.slice(0, 16)}\``,
    `- **Occurrences:** ${issue.occurrenceCount}`,
  ];

  if (report) {
    lines.push(
      `- **Environment:** ${PLATFORM_LABELS[report.platform]} · ${report.osInfo} · ${report.browserInfo} · ${report.viewport}`,
      `- **Build:** \`${report.clientVersion}\``,
    );
    if (report.districtOrZone) {
      lines.push(`- **Zone:** \`${report.districtOrZone}\``);
    }
    lines.push("", "```", report.rawTraceback, "```");
  }

  return lines.join("\n");
}
