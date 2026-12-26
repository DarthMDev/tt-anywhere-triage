import { sql } from "drizzle-orm";
import type { ClientPlatform, IssueSeverity, IssueStatus } from "@tt-triage/shared";
import { loadConfig } from "../config.js";
import { createDb } from "./index.js";
import { crashReports, issues } from "./schema.js";
import { analyzeCrashInput } from "../services/fingerprint.js";

interface SeedReport {
  platform: ClientPlatform;
  osInfo: string;
  browserInfo: string;
  viewport: string;
  clientVersion: string;
  districtOrZone: string | null;
  reporterTag: string | null;
  hoursAgo: number;
  consoleLogTail?: string;
}

interface SeedIssue {
  rawTraceback: string;
  status: IssueStatus;
  severity?: IssueSeverity;
  isRegression?: boolean;
  lastFixedVersion?: string | null;
  linkedPrUrl?: string | null;
  triageNotes?: string | null;
  reports: SeedReport[];
}

const SEED_ISSUES: SeedIssue[] = [
  {
    rawTraceback: `Traceback (most recent call last):
  File "pygbag/runtime/asyncio/events.py", line 84, in _run
    self._context.run(self._callback, *self._args)
  File "panda3d/showbase/TaskManager.py", line 412, in step
    return self._runTask(task)
  File "toontown/minigame/DistributedFishingTarget.py", line 187, in __handleCatch
    pos = self.avatar.getPos()
AttributeError: 'NoneType' object has no attribute 'getPos'`,
    status: "open",
    isRegression: true,
    lastFixedVersion: "0.14.0-9c4f12a",
    linkedPrUrl: "https://github.com/example/tt-anywhere/pull/142",
    triageNotes:
      "Originally guarded null avatar in 0.14.0; reopened after async dock transition refactor in 0.14.2.",
    reports: [
      {
        platform: "ios_safari",
        osInfo: "iOS 18.2",
        browserInfo: "Safari 18.2",
        viewport: "390x844",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "DonaldsDock",
        reporterTag: "qa-maya",
        hoursAgo: 1,
        consoleLogTail: `[INFO] build=0.14.2-a81c92f platform=ios_safari viewport=390x844
[INFO] Entering zone DonaldsDock (doId=20014820)
[WARN] Fishing target callback fired after pond unload
[ERROR] AttributeError: 'NoneType' object has no attribute 'getPos'`,
      },
      {
        platform: "web_browser",
        osInfo: "macOS 15.1",
        browserInfo: "Chrome 131.0",
        viewport: "1440x900",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "FishBingo",
        reporterTag: "dev-kris",
        hoursAgo: 3,
        consoleLogTail: `[INFO] build=0.14.2-a81c92f zone=FishBingo
[INFO] Player clicked cast while zone transition pending
[ERROR] AttributeError: 'NoneType' object has no attribute 'getPos'`,
      },
      {
        platform: "android_webview",
        osInfo: "Android 15",
        browserInfo: "WebView 130.0",
        viewport: "412x915",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "DonaldsDock",
        reporterTag: null,
        hoursAgo: 7,
      },
      {
        platform: "desktop_electron",
        osInfo: "Windows 11",
        browserInfo: "Electron 33.2 / Chromium 130",
        viewport: "1920x1080",
        clientVersion: "0.13.9-4b11e02",
        districtOrZone: "DonaldsDock",
        reporterTag: "beta-tom",
        hoursAgo: 96,
      },
    ],
  },
  {
    rawTraceback: `WebGLContextLost: Context lost during texture atlas reload
    at uploadCompressedAtlas (https://play.example.invalid/wasm/webgl-bridge.js:318:14)
    at flushTextureQueue (https://play.example.invalid/wasm/webgl-bridge.js:402:9)`,
    status: "open",
    severity: "critical",
    triageNotes: "Correlates with iOS Safari tab backgrounding and high-DPI DPR=3 atlas swaps.",
    reports: [
      {
        platform: "ios_safari",
        osInfo: "iOS 18.1",
        browserInfo: "Safari 18.1",
        viewport: "393x852",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "ToonValley",
        reporterTag: "ios-tester-1",
        hoursAgo: 0.5,
        consoleLogTail: `[INFO] ?log=1 capture started
[WARN] visibilitychange -> hidden
[WARN] visibilitychange -> visible (elapsed 14.2s)
[INFO] Rebuilding 2048x2048 atlas batch #4
[ERROR] WebGLContextLost: Context lost during texture atlas reload`,
      },
      {
        platform: "ios_safari",
        osInfo: "iOS 17.6",
        browserInfo: "Safari 17.6",
        viewport: "430x932",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "GiggleGrove",
        reporterTag: "ios-tester-2",
        hoursAgo: 4,
      },
      {
        platform: "ios_safari",
        osInfo: "iOS 18.2",
        browserInfo: "Safari 18.2",
        viewport: "820x1180",
        clientVersion: "0.14.1-7e2b910",
        districtOrZone: "VP_Lobby",
        reporterTag: null,
        hoursAgo: 18,
      },
      {
        platform: "android_webview",
        osInfo: "Android 14",
        browserInfo: "WebView 129.0",
        viewport: "360x800",
        clientVersion: "0.14.1-7e2b910",
        districtOrZone: "ToonValley",
        reporterTag: null,
        hoursAgo: 31,
      },
    ],
  },
  {
    rawTraceback: `RuntimeError: memory access out of bounds
    at pygbag_wasm_malloc (https://play.example.invalid/wasm/pygbag.wasm:18244:5)
    at decompressArchive (https://play.example.invalid/wasm/vfs-loader.js:119:18)`,
    status: "investigating",
    severity: "critical",
    linkedPrUrl: "https://github.com/example/tt-anywhere/pull/158",
    triageNotes: "Testing streaming multifile unpack instead of buffering full archive in linear memory.",
    reports: [
      {
        platform: "ios_safari",
        osInfo: "iOS 17.5",
        browserInfo: "Safari 17.5",
        viewport: "390x844",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "AssetBootstrap",
        reporterTag: "perf-sam",
        hoursAgo: 2,
        consoleLogTail: `[INFO] WASM heap pages: 12288 (768 MiB)
[INFO] Mounting phase_5_synthetic.mf (84.3 MiB)
[ERROR] RuntimeError: memory access out of bounds`,
      },
      {
        platform: "android_webview",
        osInfo: "Android 13",
        browserInfo: "WebView 128.0",
        viewport: "393x873",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "AssetBootstrap",
        reporterTag: null,
        hoursAgo: 6,
      },
      {
        platform: "web_browser",
        osInfo: "Windows 11",
        browserInfo: "Firefox 133.0",
        viewport: "1280x720",
        clientVersion: "0.14.1-7e2b910",
        districtOrZone: "AssetBootstrap",
        reporterTag: "beta-elena",
        hoursAgo: 15,
      },
    ],
  },
  {
    rawTraceback: `Traceback (most recent call last):
  File "panda3d/direct/distributed/MsgTypes.py", line 64, in dispatch
    handler(di)
  File "otp/distributed/ClientRepositoryBase.py", line 310, in handleUpdateField
    obj = self.doId2do[doId]
  File "toontown/toon/LocalToon.py", line 512, in syncInventory
    self.inventory.setCount(trackId, qty)
KeyError: 'doId=100428191'`,
    status: "open",
    severity: "high",
    triageNotes: "Happens on rapid district hop before old shard interests finish unregistering.",
    reports: [
      {
        platform: "desktop_electron",
        osInfo: "Linux (Arch)",
        browserInfo: "Electron 33.2 / Chromium 130",
        viewport: "1920x1080",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "SillyMeadow",
        reporterTag: "dev-lee",
        hoursAgo: 2.5,
      },
      {
        platform: "web_browser",
        osInfo: "macOS 15.1",
        browserInfo: "Chrome 131.0",
        viewport: "1512x982",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "SillyMeadow",
        reporterTag: null,
        hoursAgo: 11,
      },
      {
        platform: "android_webview",
        osInfo: "Android 15",
        browserInfo: "WebView 130.0",
        viewport: "412x915",
        clientVersion: "0.14.1-7e2b910",
        districtOrZone: "GiggleGrove",
        reporterTag: null,
        hoursAgo: 22,
      },
    ],
  },
  {
    rawTraceback: `UnhandledRejection: SecurityError: Failed to execute 'open' on 'IDBFactory': access denied in private browsing
    at openVfsStore (https://play.example.invalid/wasm/idb-vfs.js:47:11)
    at initFilesystem (https://play.example.invalid/wasm/boot.js:203:16)`,
    status: "investigating",
    severity: "high",
    triageNotes: "Fallback to ephemeral in-memory VFS needed when IndexedDB throws SecurityError.",
    reports: [
      {
        platform: "ios_safari",
        osInfo: "iOS 18.2",
        browserInfo: "Safari 18.2 (Private)",
        viewport: "390x844",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "LoginScreen",
        reporterTag: "qa-maya",
        hoursAgo: 5,
        consoleLogTail: `[INFO] Initializing IndexedDB VFS cache
[WARN] StorageManager.estimate() unavailable
[ERROR] UnhandledRejection: SecurityError: Failed to execute 'open' on 'IDBFactory'`,
      },
      {
        platform: "web_browser",
        osInfo: "Linux (Ubuntu)",
        browserInfo: "Firefox 133.0 (Private)",
        viewport: "1366x768",
        clientVersion: "0.14.1-7e2b910",
        districtOrZone: "LoginScreen",
        reporterTag: null,
        hoursAgo: 29,
      },
    ],
  },
  {
    rawTraceback: `NotAllowedError: AudioContext resume blocked before user gesture
    at ensureAudioUnlocked (https://play.example.invalid/wasm/audio-worklet.js:61:19)
    at onSceneEnter (https://play.example.invalid/wasm/bridge.js:144:5)`,
    status: "open",
    severity: "medium",
    reports: [
      {
        platform: "android_webview",
        osInfo: "Android 14",
        browserInfo: "WebView 130.0",
        viewport: "412x915",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "ToonValley",
        reporterTag: "android-qa",
        hoursAgo: 6.5,
      },
      {
        platform: "android_webview",
        osInfo: "Android 15",
        browserInfo: "WebView 130.0",
        viewport: "393x873",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "DonaldsDock",
        reporterTag: null,
        hoursAgo: 13,
      },
      {
        platform: "ios_safari",
        osInfo: "iOS 18.2",
        browserInfo: "Safari 18.2",
        viewport: "390x844",
        clientVersion: "0.14.1-7e2b910",
        districtOrZone: "ToonValley",
        reporterTag: null,
        hoursAgo: 44,
      },
    ],
  },
  {
    rawTraceback: `Traceback (most recent call last):
  File "panda3d/direct/task/Task.py", line 251, in __step
    result = self._function(task)
  File "toontown/hood/HoodDataAI.py", line 142, in spawnZoneProps
    node.setScale(scaleVec)
TypeError: expected LVecBase3f, received NoneType`,
    status: "fixed",
    severity: "high",
    lastFixedVersion: "0.14.1-7e2b910",
    linkedPrUrl: "https://github.com/example/tt-anywhere/pull/137",
    triageNotes: "Added default scale fallback (1, 1, 1) when prop manifest omits scale field.",
    reports: [
      {
        platform: "desktop_electron",
        osInfo: "Windows 11",
        browserInfo: "Electron 33.0 / Chromium 130",
        viewport: "2560x1440",
        clientVersion: "0.14.0-9c4f12a",
        districtOrZone: "GiggleGrove",
        reporterTag: "dev-kris",
        hoursAgo: 52,
      },
      {
        platform: "web_browser",
        osInfo: "Windows 11",
        browserInfo: "Chrome 130.0",
        viewport: "1920x1080",
        clientVersion: "0.14.0-9c4f12a",
        districtOrZone: "GiggleGrove",
        reporterTag: null,
        hoursAgo: 74,
      },
    ],
  },
  {
    rawTraceback: `Traceback (most recent call last):
  File "otp/avatar/AvatarManager.py", line 88, in loadHeadModel
    mesh = loader.loadModel(modelPath)
  File "toontown/makeatoon/BodyShop.py", line 219, in previewSelection
    self.headNode.reparentTo(self.stage)
AssertionError: NodePath is empty during previewSelection`,
    status: "open",
    severity: "high",
    reports: [
      {
        platform: "desktop_electron",
        osInfo: "macOS 15.1",
        browserInfo: "Electron 33.2 / Chromium 130",
        viewport: "1512x982",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "MakeAToon",
        reporterTag: "beta-nora",
        hoursAgo: 9,
      },
      {
        platform: "web_browser",
        osInfo: "macOS 15.0",
        browserInfo: "Edge 131.0",
        viewport: "1440x900",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "MakeAToon",
        reporterTag: null,
        hoursAgo: 19,
      },
    ],
  },
  {
    rawTraceback: `ResizeObserverError: ResizeObserver loop completed with undelivered notifications
    at onCanvasResize (https://play.example.invalid/shell/viewport.js:29:12)`,
    status: "ignored",
    severity: "low",
    triageNotes: "Benign Chromium notification during split-screen resize; no visual or gameplay impact.",
    reports: [
      {
        platform: "web_browser",
        osInfo: "Windows 11",
        browserInfo: "Chrome 131.0",
        viewport: "1024x768",
        clientVersion: "0.14.2-a81c92f",
        districtOrZone: "ToonValley",
        reporterTag: null,
        hoursAgo: 14,
      },
      {
        platform: "desktop_electron",
        osInfo: "Windows 11",
        browserInfo: "Electron 33.2 / Chromium 130",
        viewport: "1280x720",
        clientVersion: "0.14.1-7e2b910",
        districtOrZone: "ToonValley",
        reporterTag: null,
        hoursAgo: 62,
      },
    ],
  },
  {
    rawTraceback: `Traceback (most recent call last):
  File "panda3d/net/WebSocketBridge.py", line 193, in onFrame
    self._dispatch(frame)
  File "toontown/distributed/ShardStatus.py", line 74, in parseHeartbeat
    pop = int(fields["population"])
ValueError: invalid literal for int() with base 10: 'starting'`,
    status: "fixed",
    severity: "medium",
    lastFixedVersion: "0.14.2-a81c92f",
    linkedPrUrl: "https://github.com/example/tt-anywhere/pull/151",
    triageNotes: "Server emits 'starting' briefly during nightly restart. Fixed client parser to coerce to 0.",
    reports: [
      {
        platform: "web_browser",
        osInfo: "Linux (Fedora)",
        browserInfo: "Firefox 133.0",
        viewport: "1920x1080",
        clientVersion: "0.14.1-7e2b910",
        districtOrZone: "ShardPicker",
        reporterTag: "dev-lee",
        hoursAgo: 38,
      },
      {
        platform: "android_webview",
        osInfo: "Android 14",
        browserInfo: "WebView 129.0",
        viewport: "412x915",
        clientVersion: "0.14.1-7e2b910",
        districtOrZone: "ShardPicker",
        reporterTag: null,
        hoursAgo: 40,
      },
    ],
  },
];

async function main() {
  const reset = process.argv.includes("--reset");
  const config = loadConfig();
  const { db, pool } = createDb(config.DATABASE_URL);

  try {
    if (reset) {
      await db.execute(sql`TRUNCATE TABLE crash_reports, issues RESTART IDENTITY CASCADE`);
      console.log("Cleared existing issues and crash_reports.");
    } else {
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(issues);
      if (count > 0) {
        console.log(`Database already has ${count} issue(s); skipping seed. Use --reset to reseed.`);
        return;
      }
    }

    const now = Date.now();
    let totalReports = 0;

    for (const seed of SEED_ISSUES) {
      const analysis = analyzeCrashInput(seed.rawTraceback);
      const timestamps = seed.reports.map((r) => new Date(now - r.hoursAgo * 3_600_000));
      const firstSeenAt = new Date(Math.min(...timestamps.map((d) => d.getTime())));
      const lastSeenAt = new Date(Math.max(...timestamps.map((d) => d.getTime())));

      const [insertedIssue] = await db
        .insert(issues)
        .values({
          fingerprint: analysis.fingerprint,
          title: analysis.title,
          exceptionType: analysis.exceptionType,
          culpritFrame: analysis.culpritFrame,
          status: seed.status,
          severity: seed.severity ?? analysis.severity,
          isRegression: seed.isRegression ?? false,
          lastFixedVersion: seed.lastFixedVersion ?? null,
          occurrenceCount: seed.reports.length,
          firstSeenAt,
          lastSeenAt,
          linkedPrUrl: seed.linkedPrUrl ?? null,
          triageNotes: seed.triageNotes ?? null,
        })
        .returning({ id: issues.id });

      for (let i = 0; i < seed.reports.length; i++) {
        const r = seed.reports[i];
        await db.insert(crashReports).values({
          issueId: insertedIssue.id,
          rawTraceback: analysis.rawTraceback,
          parsedFrames: analysis.parsedFrames,
          consoleLogTail: r.consoleLogTail ?? null,
          clientVersion: r.clientVersion,
          platform: r.platform,
          osInfo: r.osInfo,
          browserInfo: r.browserInfo,
          viewport: r.viewport,
          districtOrZone: r.districtOrZone,
          reporterTag: r.reporterTag,
          createdAt: timestamps[i],
        });
        totalReports++;
      }
    }

    console.log(`Seeded ${SEED_ISSUES.length} issues and ${totalReports} crash reports.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
