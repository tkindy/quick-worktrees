import { spawnSync } from "node:child_process";
import { basename } from "node:path";
import { getOrCreateCachedSession } from "./cache.js";

function runRex(...args: string[]): string {
  const result = spawnSync("rex", args, {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error) {
    if ("code" in result.error && result.error.code === "ENOENT") {
      throw new Error("The Rex CLI is required on PATH");
    }
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(result.stderr.trim().replace(/^Error: /, "") || `rex ${args[0]} failed`);
  }
  return result.stdout;
}

function sessionExists(sessionId: string): boolean {
  const { sessions }: { sessions: { session_id: string }[] | null } =
    JSON.parse(runRex("ls", "--json"));
  return sessions?.some((session) => session.session_id === sessionId) ?? false;
}

function createSession(worktreePath: string, setupScript?: string): string {
  const name = basename(worktreePath);
  const label = name.startsWith("-") ? `wt ${name}` : name;
  const args = ["new", "--cwd", worktreePath, "--json", label];
  if (setupScript) {
    // Leave an interactive shell in the session even if setup fails.
    args.push(
      "--", "/bin/bash", "-c",
      '/bin/bash -c "$1"; exec "${SHELL:-/bin/sh}" -il',
      "wt-setup", setupScript,
    );
  }
  const { session_id: sessionId } = JSON.parse(runRex(...args));
  if (typeof sessionId !== "string" || !sessionId.startsWith("session:")) {
    throw new Error("Rex did not return a session ID");
  }
  return sessionId;
}

export function openWorktreeSession(
  worktreePath: string,
  { fresh, setupScript }: { fresh?: boolean; setupScript?: string } = {},
): void {
  const { sessionId, created } = getOrCreateCachedSession(
    worktreePath,
    (cachedId) => !fresh && sessionExists(cachedId),
    () => createSession(worktreePath, setupScript),
  );

  if (created) console.log(`Opened Rex session for ${worktreePath}`);

  try {
    runRex("do", "session.select", `session_id=${sessionId}`, "--timeout", "5s");
    if (!created) console.log(`Focused existing Rex session for ${worktreePath}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Could not select Rex session ${sessionId}. ${message}`);
  }
}

// A pane keeps its REX_BLOCK when its tab moves between sessions, so ask Rex which session holds it now.
export function getCurrentSessionId(): string | undefined {
  if (!process.env.REX_BLOCK) return;
  try {
    const { session_id: sessionId } = JSON.parse(runRex("whoami", "--json"));
    return typeof sessionId === "string" ? sessionId : undefined;
  } catch {
    return;
  }
}

export function closeSession(sessionId: string): void {
  runRex("kill", sessionId);
}
