import { basename, join } from "node:path";
import { homedir } from "node:os";
import { getMainRepoName, getWorktreeCreatedAt, isWorktreeAvailable, listWorktrees, removeWorktree } from "../lib/git.js";

export function trim(options?: { keep?: string; dryRun?: boolean }): void {
  const keep = Number(options?.keep ?? 5);
  if (!Number.isInteger(keep) || keep < 0) {
    console.error("Error: --keep must be a non-negative integer");
    process.exit(1);
  }

  const parentDir = join(homedir(), ".wt", "worktrees", getMainRepoName());
  const worktrees = listWorktrees().filter((wt) => wt.path.startsWith(parentDir + "/"));

  // Remove the newest idle worktrees first so long-lived names survive.
  const toRemove = worktrees
    .filter((wt) => isWorktreeAvailable(wt.path))
    .map((wt) => ({ path: wt.path, createdAt: getWorktreeCreatedAt(wt.path) }))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, Math.max(0, worktrees.length - keep));

  if (toRemove.length === 0) {
    console.log("Nothing to trim");
    return;
  }

  for (const { path } of toRemove) {
    if (options?.dryRun) {
      console.log(`Would remove ${basename(path)}`);
    } else {
      removeWorktree(path);
      console.log(`Removed ${basename(path)}`);
    }
  }
}
