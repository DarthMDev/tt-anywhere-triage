import { describe, expect, it } from "vitest";
import {
  analyzeCrashInput,
  computeFingerprint,
  normalizeFilePath,
  normalizeText,
  parseRawLog,
  parseStackTrace,
} from "../services/fingerprint.js";

describe("fingerprint service", () => {
  it("parses Python tracebacks, flags game frames, and picks the culprit frame", () => {
    const tb = `Traceback (most recent call last):
  File "/srv/pygbag/runtime/asyncio/events.py", line 84, in _run
    self._context.run(self._callback, *self._args)
  File "/data/data/toontown/assets/panda3d/showbase/TaskManager.py", line 412, in step
    return self._runTask(task)
  File "/data/data/toontown/assets/toontown/minigame/DistributedFishingTarget.py", line 187, in __handleCatch
    pos = self.avatar.getPos()
AttributeError: 'NoneType' object has no attribute 'getPos'`;

    const result = analyzeCrashInput(tb);
    expect(result.exceptionType).toBe("AttributeError");
    expect(result.title).toBe("AttributeError: 'NoneType' object has no attribute 'getPos'");
    expect(result.culpritFrame).toBe(
      "toontown/minigame/DistributedFishingTarget.py in __handleCatch",
    );
    expect(result.parsedFrames).toHaveLength(3);
    expect(result.parsedFrames[0].is_game_code).toBe(false);
    expect(result.parsedFrames[1].is_game_code).toBe(false);
    expect(result.parsedFrames[2].is_game_code).toBe(true);
    expect(result.parsedFrames[2].code).toBe("pos = self.avatar.getPos()");
    expect(result.severity).toBe("high");
    expect(result.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("produces identical fingerprints across addresses, line drift, mount paths, and IDs", () => {
    const tbA = `Traceback (most recent call last):
  File "/home/builder/wasm/otp/distributed/ClientRepositoryBase.py", line 310, in handleUpdateField
    obj = self.doId2do[doId]
  File "/home/builder/wasm/toontown/hood/HoodLoader.py", line 92, in loadZone
    node = self.geom.find('**/zone_0x7f8b1c402a10')
KeyError: 'doId=100428191 at 2026-12-20T03:11:02Z uuid=550e8400-e29b-41d4-a716-446655440000'`;

    const tbB = `Traceback (most recent call last):
  File "https://cdn.example.invalid/build/otp/distributed/ClientRepositoryBase.py?v=99", line 325, in handleUpdateField
    obj = self.doId2do[doId]
  File "/srv/app/toontown/hood/HoodLoader.py", line 108, in loadZone
    node = self.geom.find('**/zone_0xdeadbeef0042')
KeyError: 'doId=998123441 at 2026-12-25T21:44:59Z uuid=123e4567-e89b-12d3-a456-426614174000'`;

    const a = analyzeCrashInput(tbA);
    const b = analyzeCrashInput(tbB);
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(a.culpritFrame).toBe("toontown/hood/HoodLoader.py in loadZone");
  });

  it("handles chained Python exceptions using the outer/final exception", () => {
    const tb = `Traceback (most recent call last):
  File "toontown/toonbase/ClientStart.py", line 41, in mountVfs
    vfs.mount("phase_3.mf")
FileNotFoundError: phase_3.mf not found

During handling of the above exception, another exception occurred:

Traceback (most recent call last):
  File "toontown/toonbase/ClientStart.py", line 55, in startGame
    raise RuntimeError("Asset mount failed for phase_3.mf")
RuntimeError: Asset mount failed for phase_3.mf`;

    const parsed = parseStackTrace(tb);
    expect(parsed.exceptionType).toBe("RuntimeError");
    expect(parsed.frames.some((f) => f.func === "startGame")).toBe(true);
    expect(parsed.frames.every((f) => f.is_game_code)).toBe(true);
  });

  it("parses V8 and Safari JS/WASM stack traces", () => {
    const v8 = `RuntimeError: memory access out of bounds
    at wasm_texture_upload (https://play.example.invalid/wasm/pygbag.wasm:14201:12)
    at loadAtlas (https://play.example.invalid/app/render.js:88:7)`;
    const v8Analysis = analyzeCrashInput(v8);
    expect(v8Analysis.exceptionType).toBe("RuntimeError");
    expect(v8Analysis.severity).toBe("critical");
    expect(v8Analysis.parsedFrames).toHaveLength(2);

    const safari = `TypeError: undefined is not an object (evaluating 'gl.bindTexture')
bindSlot@https://play.example.invalid/wasm/webgl-bridge.js:214:19
renderFrame@https://play.example.invalid/wasm/webgl-bridge.js:501:8`;
    const safariAnalysis = analyzeCrashInput(safari);
    expect(safariAnalysis.exceptionType).toBe("TypeError");
    expect(safariAnalysis.parsedFrames).toHaveLength(2);
    expect(safariAnalysis.parsedFrames[0].func).toBe("bindSlot");
  });

  it("keeps frameless WebGLContextLost and WASM errors distinct by normalized message", () => {
    const fp1 = computeFingerprint(
      "WebGLContextLost",
      "Context lost during texture atlas reload at 0x7fff1001",
      [],
    );
    const fp2 = computeFingerprint(
      "WebGLContextLost",
      "Context lost during texture atlas reload at 0x7fff9999",
      [],
    );
    const fp3 = computeFingerprint(
      "WebGLContextLost",
      "Context lost during shader compilation",
      [],
    );
    expect(fp1).toBe(fp2);
    expect(fp1).not.toBe(fp3);
  });

  it("extracts metadata, scrubs IPs, isolates traceback, and tails ?log=1 dumps", () => {
    const rawLog = `Build: 0.14.2-a81c92f
OS: iOS 18.2
User-Agent: Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1
Viewport: 390 x 844
District: Silly Meadow
[INFO] Connecting to 192.168.1.44:7198
[INFO] Loaded VFS from fe80::1ff:fe23:4567:890a
Traceback (most recent call last):
  File "panda3d/core/AudioManager.py", line 12, in play
    self._ctx.resume()
  File "toontown/audio/SoundFX.py", line 44, in triggerSfx
    self.manager.play(handle)
NotAllowedError: AudioContext resume blocked before user gesture
[INFO] End of dump`;

    const extracted = parseRawLog(rawLog);
    expect(extracted.detectedMetadata.clientVersion).toBe("0.14.2-a81c92f");
    expect(extracted.detectedMetadata.platform).toBe("ios_safari");
    expect(extracted.detectedMetadata.osInfo).toBe("iOS 18.2");
    expect(extracted.detectedMetadata.viewport).toBe("390x844");
    expect(extracted.detectedMetadata.districtOrZone).toBe("Silly Meadow");
    expect(extracted.consoleLogTail).not.toContain("192.168.1.44");
    expect(extracted.consoleLogTail).not.toContain("fe80::1ff:fe23:4567:890a");
    expect(extracted.consoleLogTail).toContain("[ip]");
    expect(extracted.rawTraceback).toContain("Traceback (most recent call last):");
    expect(extracted.rawTraceback).toContain("NotAllowedError:");
    expect(extracted.rawTraceback).not.toContain("[INFO] End of dump");
  });

  it("normalizes volatile tokens and paths cleanly", () => {
    expect(normalizeFilePath("https://host.test/builds/123/toontown/toon/LocalToon.py?rev=9")).toBe(
      "toontown/toon/LocalToon.py",
    );
    expect(normalizeText("doId=482910 ptr=0x7f8b1c402a10 at 2026-12-26T01:30:00Z")).toBe(
      "doId=<id> ptr=<addr> at <ts>",
    );
  });
});
