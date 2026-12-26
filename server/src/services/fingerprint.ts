import crypto from "node:crypto";
import type {
  ClientPlatform,
  DetectedMetadata,
  IssueSeverity,
  ParsedFrame,
} from "@tt-triage/shared";

const MAX_CONSOLE_TAIL_LINES = 120;
const HASH_FRAME_LIMIT = 5;

const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const IPV6_RE = /\b(?:[0-9a-fA-F]{1,4}:){3,7}[0-9a-fA-F]{1,4}\b/g;
const HEX_ADDR_RE = /\b0x[0-9a-fA-F]{4,}\b/g;
const UUID_RE =
  /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g;
const ISO_TS_RE =
  /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/g;
const CLOCK_TS_RE = /\b\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?\b/g;
const ENTITY_ID_RE =
  /\b(doId|zoneId|avId|avatarId|districtId|channelId|pid)([=:\s]+)\d+\b/gi;
const NUMERIC_RUN_RE = /\b\d{5,}\b/g;

const PY_TB_HEADER = "Traceback (most recent call last):";
const PY_CHAIN_MARKERS = [
  "During handling of the above exception, another exception occurred:",
  "The above exception was the direct cause of the following exception:",
];

const PY_FRAME_RE = /^\s*File "([^"]+)", line (\d+), in (.+?)\s*$/;
const PY_EXC_RE = /^([A-Za-z_][A-Za-z0-9_.]*(?:Error|Exception|Warning|Exit|Interrupt|Fault)?)(?::\s*(.*))?$/;

const JS_V8_FRAME_RE = /^\s*at\s+(?:async\s+)?(?:(.+?)\s+\((.+?):(\d+):(\d+)\)|(.+?):(\d+):(\d+))\s*$/;
const JS_SAFARI_FRAME_RE = /^\s*([^@\s]*)@(.+?):(\d+)(?::(\d+))?\s*$/;
const JS_EXC_RE =
  /^(WebGLContextLost|UnhandledRejection|Uncaught\s+\w+|(?:Type|Reference|Range|Syntax|URI|Eval|Runtime|Abort|NotAllowed|Security|QuotaExceeded)Error|Error)(?::\s*(.*))?$/;

const GAME_CODE_RE = /(?:^|\/)(?:toontown|otp)\//i;

export interface CrashAnalysis {
  exceptionType: string;
  title: string;
  culpritFrame: string;
  fingerprint: string;
  severity: IssueSeverity;
  parsedFrames: ParsedFrame[];
  rawTraceback: string;
  consoleLogTail: string | null;
  detectedMetadata: DetectedMetadata;
}

export function scrubIps(text: string): string {
  return text.replace(IPV4_RE, "[ip]").replace(IPV6_RE, "[ip]");
}

export function normalizeText(input: string): string {
  return input
    .replace(UUID_RE, "<uuid>")
    .replace(ISO_TS_RE, "<ts>")
    .replace(CLOCK_TS_RE, "<ts>")
    .replace(IPV4_RE, "<ip>")
    .replace(IPV6_RE, "<ip>")
    .replace(HEX_ADDR_RE, "<addr>")
    .replace(ENTITY_ID_RE, "$1$2<id>")
    .replace(NUMERIC_RUN_RE, "<num>")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeFilePath(rawPath: string): string {
  let p = rawPath.trim().replace(/\\/g, "/");

  // Strip URL origins and cache-busting query/hash strings.
  p = p.replace(/^https?:\/\/[^/]+\//i, "");
  p = p.replace(/[?#].*$/, "");

  // Strip common build/VFS/PyInstaller/pygbag mount prefixes before matching packages.
  p = p.replace(/^\/?(?:data\/data\/[^/]+\/|app\/|srv\/|var\/|home\/[^/]+\/|users\/[^/]+\/)+/i, "");
  p = p.replace(/^(?:assets\/)+/i, "");
  p = p.replace(/^(?:python\d+(?:\.\d+)?\/site-packages\/)/i, "");

  // Anchor at the innermost known package root (handles paths like .../toontown/assets/toontown/...).
  const gameMatch = p.match(/(?:.*\/)?((?:toontown|otp|panda3d|direct|pygbag)\/.*)$/i);
  if (gameMatch) {
    return gameMatch[1];
  }

  p = p.replace(/^\/+/, "");
  return p || rawPath.trim();
}

export function isGameCodePath(normalizedPath: string): boolean {
  return GAME_CODE_RE.test(normalizedPath);
}

export function inferPlatformFromText(text: string): ClientPlatform | null {
  const lower = text.toLowerCase();
  if (
    lower.includes("ios_safari") ||
    /\b(iphone|ipad|ipod|ios)\b/.test(lower) ||
    (lower.includes("safari") && lower.includes("mobile"))
  ) {
    return "ios_safari";
  }
  if (
    lower.includes("android_webview") ||
    (lower.includes("android") && (lower.includes("wv") || lower.includes("webview") || lower.includes("chrome")))
  ) {
    return "android_webview";
  }
  if (lower.includes("desktop_electron") || lower.includes("electron/")) {
    return "desktop_electron";
  }
  if (
    lower.includes("web_browser") ||
    lower.includes("chrome/") ||
    lower.includes("firefox/") ||
    lower.includes("safari/") ||
    lower.includes("edg/")
  ) {
    return "web_browser";
  }
  return null;
}

function extractMetadata(text: string): DetectedMetadata {
  const lines = text.split(/\r?\n/);
  let clientVersion: string | null = null;
  let platform: ClientPlatform | null = null;
  let osInfo: string | null = null;
  let browserInfo: string | null = null;
  let viewport: string | null = null;
  let districtOrZone: string | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const kv = trimmed.match(
      /^(?:\[[^\]]+\]\s*)?(build|commit|version|client[_\s-]?version|platform|os|user[_\s-]?agent|ua|browser|viewport|screen|district|zone)\s*[:=]\s*(.+)$/i,
    );
    if (!kv) continue;

    const key = kv[1].toLowerCase().replace(/[\s_-]+/g, "");
    const value = kv[2].trim();
    if (!value) continue;

    if (!clientVersion && (key === "build" || key === "commit" || key === "version" || key === "clientversion")) {
      clientVersion = value.slice(0, 128);
    } else if (!platform && key === "platform") {
      platform = inferPlatformFromText(value);
    } else if (!osInfo && key === "os") {
      osInfo = value.slice(0, 256);
    } else if (!browserInfo && (key === "useragent" || key === "ua" || key === "browser")) {
      browserInfo = value.slice(0, 256);
      if (!platform) platform = inferPlatformFromText(value);
    } else if (!viewport && (key === "viewport" || key === "screen")) {
      const vpMatch = value.match(/(\d{2,5})\s*[x×]\s*(\d{2,5})/i);
      viewport = vpMatch ? `${vpMatch[1]}x${vpMatch[2]}` : value.slice(0, 64);
    } else if (!districtOrZone && (key === "district" || key === "zone")) {
      districtOrZone = value.slice(0, 128);
    }
  }

  if (!platform) {
    platform = inferPlatformFromText(osInfo ?? "") ?? inferPlatformFromText(browserInfo ?? "");
  }

  return {
    clientVersion,
    platform,
    osInfo,
    browserInfo,
    viewport,
    districtOrZone,
  };
}

function isolateTraceback(rawText: string): string {
  const lines = rawText.split(/\r?\n/);

  // Prefer the start of the first traceback block (so chained exceptions stay intact).
  const pyStart = lines.findIndex((l) => l.includes(PY_TB_HEADER));
  if (pyStart !== -1) {
    // Capture chained blocks until a clear console separator or unrelated log prefix after the exception line.
    let seenException = false;
    const collected: string[] = [];
    for (let i = pyStart; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed.includes(PY_TB_HEADER) || PY_CHAIN_MARKERS.some((m) => trimmed.includes(m))) {
        seenException = false;
        collected.push(line);
        continue;
      }

      if (seenException) {
        if (!trimmed) break;
        if (/^(?:={4,}|-{4,}|\[(?:INFO|DEBUG|WARN|ERROR|LOG|PANDA|PYGBAG)\])/i.test(trimmed)) {
          break;
        }
        // Continuation lines on some exception messages start indented or carry context.
        if (!/^\s/.test(line) && !trimmed.startsWith("...")) {
          break;
        }
      }

      collected.push(line);

      if (
        !PY_FRAME_RE.test(line) &&
        !/^\s/.test(line) &&
        trimmed.length > 0 &&
        PY_EXC_RE.test(trimmed) &&
        !trimmed.includes(PY_TB_HEADER)
      ) {
        seenException = true;
      }
    }
    return collected.join("\n").trim();
  }

  // Fallback to JS / WASM error line + attached stack frames.
  const jsStart = lines.findIndex((l) => JS_EXC_RE.test(stripLogPrefix(l)));
  if (jsStart !== -1) {
    const collected = [stripLogPrefix(lines[jsStart])];
    for (let i = jsStart + 1; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) break;
      if (JS_V8_FRAME_RE.test(line) || JS_SAFARI_FRAME_RE.test(line)) {
        collected.push(line);
      } else if (collected.length === 1 && !/^(?:={4,}|-{4,}|\[)/.test(trimmed)) {
        collected.push(line);
      } else {
        break;
      }
    }
    return collected.join("\n").trim();
  }

  // Return last non-empty block if no structured header matched.
  return rawText.trim().split(/\r?\n/).slice(-30).join("\n").trim();
}

function stripLogPrefix(line: string): string {
  return line
    .trim()
    .replace(/^(?:\[\d{4}-\d{2}-\d{2}[^\]]*\]\s*|\[\d{2}:\d{2}:\d{2}[^\]]*\]\s*|\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}\S*\s+)/, "")
    .replace(/^(?:\[(?:ERROR|FATAL|WARN|CRITICAL|JS|WASM|PYGBAG)\]\s*)+/i, "")
    .replace(/^(?:ERROR|FATAL|CRITICAL):\s*/i, "")
    .trim();
}

export function parseRawLog(rawLog: string): {
  rawTraceback: string;
  consoleLogTail: string | null;
  detectedMetadata: DetectedMetadata;
} {
  const scrubbed = scrubIps(rawLog);
  const detectedMetadata = extractMetadata(scrubbed);
  const rawTraceback = isolateTraceback(scrubbed);

  const allLines = scrubbed.split(/\r?\n/);
  const tailLines = allLines.slice(-MAX_CONSOLE_TAIL_LINES);
  const consoleLogTail = allLines.length > 0 ? tailLines.join("\n").trim() || null : null;

  return { rawTraceback, consoleLogTail, detectedMetadata };
}

export function parseStackTrace(rawTraceback: string): {
  exceptionType: string;
  message: string;
  frames: ParsedFrame[];
} {
  const lines = rawTraceback.split(/\r?\n/);
  const frames: ParsedFrame[] = [];
  let exceptionType = "UnknownError";
  let message = "";

  // Use the last traceback section for exception type if chained.
  const hasPythonTb = rawTraceback.includes(PY_TB_HEADER) || lines.some((l) => PY_FRAME_RE.test(l));

  if (hasPythonTb) {
    let lastExcLine = "";
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const frameMatch = line.match(PY_FRAME_RE);
      if (frameMatch) {
        const file = normalizeFilePath(frameMatch[1]);
        const lineNum = Number.parseInt(frameMatch[2], 10);
        const func = frameMatch[3].trim();
        let code: string | null = null;
        const nextLine = lines[i + 1];
        if (
          nextLine !== undefined &&
          /^\s{2,}\S/.test(nextLine) &&
          !PY_FRAME_RE.test(nextLine) &&
          !nextLine.trim().startsWith("^") &&
          !nextLine.trim().startsWith("~")
        ) {
          code = nextLine.trim();
          i++;
        }
        frames.push({
          file,
          line: Number.isNaN(lineNum) ? null : lineNum,
          func,
          code,
          is_game_code: isGameCodePath(file),
        });
        continue;
      }

      const trimmed = line.trim();
      if (
        trimmed &&
        !trimmed.startsWith(PY_TB_HEADER) &&
        !PY_CHAIN_MARKERS.includes(trimmed) &&
        !/^\s/.test(line) &&
        !trimmed.startsWith("^") &&
        !trimmed.startsWith("~")
      ) {
        const excMatch = trimmed.match(PY_EXC_RE);
        if (excMatch) {
          lastExcLine = trimmed;
        }
      }
    }

    if (lastExcLine) {
      const m = lastExcLine.match(PY_EXC_RE);
      if (m) {
        exceptionType = m[1].split(".").pop() ?? m[1];
        message = (m[2] ?? "").trim();
      }
    }
    return { exceptionType, message, frames };
  }

  // JS / WASM / Safari stack trace parsing.
  for (const line of lines) {
    const v8Match = line.match(JS_V8_FRAME_RE);
    if (v8Match) {
      const func = (v8Match[1] ?? "<anonymous>").trim();
      const rawFile = v8Match[2] ?? v8Match[5];
      const lineNum = Number.parseInt(v8Match[3] ?? v8Match[6], 10);
      const file = normalizeFilePath(rawFile);
      frames.push({
        file,
        line: Number.isNaN(lineNum) ? null : lineNum,
        func,
        code: null,
        is_game_code: isGameCodePath(file),
      });
      continue;
    }

    const safariMatch = line.match(JS_SAFARI_FRAME_RE);
    if (safariMatch && !safariMatch[2].startsWith("//") && safariMatch[2].includes("/")) {
      const func = (safariMatch[1] || "<anonymous>").trim();
      const file = normalizeFilePath(safariMatch[2]);
      const lineNum = Number.parseInt(safariMatch[3], 10);
      frames.push({
        file,
        line: Number.isNaN(lineNum) ? null : lineNum,
        func,
        code: null,
        is_game_code: isGameCodePath(file),
      });
      continue;
    }

    if (exceptionType === "UnknownError") {
      const cleaned = stripLogPrefix(line);
      const excMatch = cleaned.match(JS_EXC_RE);
      if (excMatch) {
        exceptionType = excMatch[1].replace(/^Uncaught\s+/, "");
        message = (excMatch[2] ?? "").trim();
      }
    }
  }

  if (exceptionType === "UnknownError") {
    const firstLine = lines.map(stripLogPrefix).find(Boolean) ?? "UnknownError";
    const colonIdx = firstLine.indexOf(":");
    if (colonIdx > 0 && colonIdx <= 64 && /^[A-Za-z0-9_.\s]+$/.test(firstLine.slice(0, colonIdx))) {
      exceptionType = firstLine.slice(0, colonIdx).trim().replace(/\s+/g, "");
      message = firstLine.slice(colonIdx + 1).trim();
    } else {
      message = firstLine;
    }
  }

  return { exceptionType, message, frames };
}

export function selectCulpritFrame(frames: ParsedFrame[]): string {
  if (frames.length === 0) return "unknown";

  // Python frames are ordered outermost -> innermost; JS frames are innermost -> outermost.
  // Detect Python style by checking if a non-game frame precedes game frames at the tail.
  const gameFrames = frames.filter((f) => f.is_game_code);
  if (gameFrames.length > 0) {
    // Prefer the deepest/innermost game frame for Python (last), or first for JS if first frame is game code.
    const culprit = frames[0].is_game_code && !frames[frames.length - 1].is_game_code
      ? gameFrames[0]
      : gameFrames[gameFrames.length - 1];
    return `${culprit.file} in ${culprit.func}`;
  }

  const last = frames[frames.length - 1];
  return `${last.file} in ${last.func}`;
}

export function computeFingerprint(
  exceptionType: string,
  message: string,
  frames: ParsedFrame[],
): string {
  const gameFrames = frames.filter((f) => f.is_game_code);
  const candidates = gameFrames.length > 0 ? gameFrames : frames;

  // Use up to 5 innermost frames; omit line numbers so minor line shifts stay grouped.
  const selected =
    candidates.length > HASH_FRAME_LIMIT
      ? candidates.slice(candidates.length - HASH_FRAME_LIMIT)
      : candidates;

  const frameSignature = selected
    .map((f) => `${f.file}:${f.func.replace(HEX_ADDR_RE, "<addr>")}`)
    .join("|");

  const payload =
    selected.length > 0
      ? `v1|${exceptionType}|${frameSignature}`
      : `v1|${exceptionType}|msg:${normalizeText(message)}`;

  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function inferSeverity(exceptionType: string, message: string): IssueSeverity {
  const combined = `${exceptionType} ${message}`.toLowerCase();
  if (
    combined.includes("webglcontextlost") ||
    combined.includes("memory access out of bounds") ||
    combined.includes("unreachable") ||
    combined.includes("memoryerror") ||
    combined.includes("out of memory") ||
    combined.includes("segmentation fault") ||
    combined.includes("gpu process crashed")
  ) {
    return "critical";
  }
  if (
    combined.includes("attributeerror") ||
    combined.includes("typeerror") ||
    combined.includes("keyerror") ||
    combined.includes("indexerror") ||
    combined.includes("assertionerror") ||
    combined.includes("unhandledrejection") ||
    combined.includes("runtimeerror")
  ) {
    return "high";
  }
  if (
    combined.includes("notallowederror") ||
    combined.includes("warning") ||
    combined.includes("timeout")
  ) {
    return "medium";
  }
  return "medium";
}

export function analyzeCrashInput(
  rawTraceback: string,
  consoleLogTail?: string | null,
): CrashAnalysis {
  const scrubbedTb = scrubIps(rawTraceback.trim());
  const detectedMetadata = extractMetadata(
    consoleLogTail ? `${scrubIps(consoleLogTail)}\n${scrubbedTb}` : scrubbedTb,
  );
  const { exceptionType, message, frames } = parseStackTrace(scrubbedTb);
  const title = message ? `${exceptionType}: ${message}`.slice(0, 512) : exceptionType.slice(0, 512);
  const culpritFrame = selectCulpritFrame(frames).slice(0, 512);
  const fingerprint = computeFingerprint(exceptionType, message, frames);
  const severity = inferSeverity(exceptionType, message);

  return {
    exceptionType: exceptionType.slice(0, 128),
    title,
    culpritFrame,
    fingerprint,
    severity,
    parsedFrames: frames,
    rawTraceback: scrubbedTb,
    consoleLogTail: consoleLogTail ? scrubIps(consoleLogTail) : null,
    detectedMetadata,
  };
}
