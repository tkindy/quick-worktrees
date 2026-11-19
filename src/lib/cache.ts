import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { homedir } from "node:os";

type SessionCache = Record<string, string>;

function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return !hasErrorCode(error, "ESRCH");
  }
}

function acquireLock(): () => void {
  const cacheDir = join(homedir(), ".wt");
  mkdirSync(cacheDir, { recursive: true });
  const lockPath = join(cacheDir, "session-cache.lock");
  const candidate = mkdtempSync(join(cacheDir, ".session-lock-"));
  const owner = `${process.pid}-${basename(candidate)}`;
  const ownerPath = join(lockPath, owner);
  const deadline = Date.now() + 30_000;
  const waitSignal = new Int32Array(new SharedArrayBuffer(4));

  try {
    writeFileSync(join(candidate, owner), "");
    while (Date.now() < deadline) {
      try {
        // Rename can replace an empty directory, but an active lock contains its owner file.
        renameSync(candidate, lockPath);
        return () => rmSync(ownerPath, { force: true });
      } catch (error) {
        if (!hasErrorCode(error, "ENOTEMPTY") && !hasErrorCode(error, "EEXIST")) throw error;
      }

      for (const entry of readdirSync(lockPath)) {
        const pid = Number.parseInt(entry, 10);
        // The unique owner filename lets a stale-lock cleanup preserve a successor's lock.
        if (pid > 0 && !isProcessRunning(pid)) {
          rmSync(join(lockPath, entry), { force: true });
        }
      }
      Atomics.wait(waitSignal, 0, 0, 50);
    }
  } finally {
    rmSync(candidate, { recursive: true, force: true });
  }
  throw new Error("Could not acquire cache lock");
}

function withLock<T>(fn: () => T): T {
  const release = acquireLock();
  try {
    return fn();
  } finally {
    release();
  }
}

function getCachePath(): string {
  return join(homedir(), ".wt", "session-cache.json");
}

function readCache(): SessionCache {
  try {
    const cache: unknown = JSON.parse(readFileSync(getCachePath(), "utf-8"));
    return cache && typeof cache === "object" && !Array.isArray(cache)
      ? cache as SessionCache
      : {};
  } catch (error) {
    if (hasErrorCode(error, "ENOENT") || error instanceof SyntaxError) return {};
    throw error;
  }
}

function writeCache(cache: SessionCache): void {
  const cachePath = getCachePath();
  const tempPath = join(dirname(cachePath), `.session-cache.${process.pid}.tmp`);
  writeFileSync(tempPath, JSON.stringify(cache, null, 2));
  renameSync(tempPath, cachePath);
}

export function getOrCreateCachedSession(
  worktreePath: string,
  sessionExists: (sessionId: string) => boolean,
  createSession: () => string,
): { sessionId: string; created: boolean } {
  return withLock(() => {
    const cache = readCache();
    const cached = cache[worktreePath];
    if (typeof cached === "string" && sessionExists(cached)) {
      return { sessionId: cached, created: false };
    }

    const sessionId = createSession();
    cache[worktreePath] = sessionId;
    writeCache(cache);
    return { sessionId, created: true };
  });
}

export function removeCachedSession(worktreePath: string): string | undefined {
  return withLock(() => {
    const cache = readCache();
    const sessionId = cache[worktreePath];
    if (typeof sessionId !== "string") return;
    delete cache[worktreePath];
    writeCache(cache);
    return sessionId;
  });
}
