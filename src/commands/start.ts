import { resolve, join } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { homedir } from "node:os";
import { getMainWorktreePath, getMainRepoName, listWorktrees, branchExists, checkoutNewBranch, checkoutBranch, createWorktree, getWorktreeByBranch, findRemoteBranch, createTrackingBranch, getDefaultBranch, isWorktreeAvailable, markWorktreeInUse, resetWorktree } from "../lib/git.js";
import { generateRandomWord } from "../lib/names.js";
import { loadConfig } from "../lib/config.js";
import { copyPaths } from "../lib/copy.js";
import { saveConfigBase } from "../lib/config-base.js";
import { focusOrOpenWorktree, openInNewWindow } from "../lib/iterm.js";
import { setCachedWindowId } from "../lib/cache.js";
import { runSetupScript } from "../lib/setup.js";

function reuseWorktree(
  worktreePath: string,
  repoName: string,
  ref: string | undefined,
  existing: boolean | undefined,
  customName: string | undefined,
): string {
  const worktreeName = worktreePath.split("/").pop()!;
  const startPoint = ref ?? execSync("git rev-parse HEAD", { encoding: "utf-8" }).trim();

  const MAX_ATTEMPTS = 5;
  let branchName = "";
  let attempts = 0;

  if (existing) {
    branchName = ref!;
  } else if (customName) {
    branchName = customName;
  } else {
    const worktreeWord = worktreeName.slice(repoName.length + 1);
    if (worktreeWord && !branchExists(worktreeWord)) {
      branchName = worktreeWord;
    } else {
      do {
        branchName = generateRandomWord();
        if (!branchExists(branchName)) break;
        attempts++;
      } while (attempts < MAX_ATTEMPTS);

      if (attempts >= MAX_ATTEMPTS) {
        console.error(`Error: Could not find an available branch name after ${MAX_ATTEMPTS} attempts.`);
        console.error("Try specifying a custom branch name with --branch-name.");
        process.exit(1);
      }
    }
  }

  const refInfo = ref ? ` from ${ref}` : "";
  console.log(`Reusing worktree: ${worktreeName}${refInfo}`);

  resetWorktree(worktreePath);

  if (existing) {
    checkoutBranch(worktreePath, branchName);
  } else {
    checkoutNewBranch(worktreePath, branchName, startPoint);
  }

  markWorktreeInUse(worktreePath);

  return worktreePath;
}

function makeNewWorktree(
  repoName: string,
  parentDir: string,
  ref: string | undefined,
  existing: boolean | undefined,
  customName: string | undefined,
): string {
  const MAX_ATTEMPTS = 5;
  let word = "";
  let branchName = "";
  let worktreeName = "";
  let worktreePath = "";
  let attempts = 0;

  do {
    word = generateRandomWord();
    branchName = existing ? ref! : (customName ?? word);
    worktreeName = `${repoName}-${word}`;
    worktreePath = resolve(parentDir, worktreeName);

    const dirExists = existsSync(worktreePath);
    const branchAlreadyExists = !existing && !customName && branchExists(branchName);

    if (!dirExists && !branchAlreadyExists) {
      break;
    }

    attempts++;
  } while (attempts < MAX_ATTEMPTS);

  if (attempts >= MAX_ATTEMPTS) {
    console.error(`Error: Could not find an available worktree name after ${MAX_ATTEMPTS} attempts.`);
    console.error("Try specifying a custom branch name with --branch-name.");
    process.exit(1);
  }

  const refInfo = ref ? ` from ${ref}` : "";
  console.log(`Creating worktree: ${worktreeName}${refInfo}`);
  mkdirSync(parentDir, { recursive: true });
  createWorktree(worktreePath, branchName, ref, existing);

  return worktreePath;
}

function useExistingWorktree(branch: string, open: boolean): boolean {
  const worktree = getWorktreeByBranch(branch);
  if (!worktree) return false;

  if (open) {
    focusOrOpenWorktree(worktree.path);
  } else {
    console.log(worktree.path);
  }
  return true;
}

export function start(
  ref?: string,
  options?: { existing?: boolean; branchName?: string; open?: boolean },
): void {
  const existing = options?.existing;
  const customName = options?.branchName;
  const open = options?.open ?? true;

  if (existing && !ref) {
    console.error("Error: --existing requires a branch name");
    process.exit(1);
  }

  if (existing && customName) {
    console.error("Error: --existing and --branch-name are mutually exclusive");
    process.exit(1);
  }

  if (existing && useExistingWorktree(ref!, open)) {
    return;
  }

  if (existing && !branchExists(ref!)) {
    const remoteBranch = findRemoteBranch(ref!);
    if (!remoteBranch) {
      console.error(`Error: Branch '${ref}' does not exist`);
      process.exit(1);
    }
    console.log(`Creating local branch '${ref}' tracking '${remoteBranch}'`);
    createTrackingBranch(ref!, remoteBranch);
  }

  if (!existing && !ref) {
    ref = getDefaultBranch() ?? undefined;
  }

  const repoRoot = getMainWorktreePath();
  const repoName = getMainRepoName();
  const parentDir = join(homedir(), ".wt", "worktrees", repoName);

  const worktrees = listWorktrees();
  const available = worktrees.find(
    (wt) => wt.path.startsWith(parentDir + "/") && isWorktreeAvailable(wt.path)
  );

  const worktreePath = available
    ? reuseWorktree(available.path, repoName, ref, existing, customName)
    : makeNewWorktree(repoName, parentDir, ref, existing, customName);

  const config = loadConfig();

  if (config?.copyPaths?.length) {
    copyPaths(repoRoot, worktreePath, config.copyPaths);
    saveConfigBase(repoRoot, worktreePath, config.copyPaths);
  }

  const setupScript = config?.scripts?.setup;

  if (!open) {
    if (setupScript) {
      runSetupScript(worktreePath, setupScript);
    }
    console.log(worktreePath);
    return;
  }

  console.log(`Opening iTerm window in: ${worktreePath}`);
  const windowId = openInNewWindow(worktreePath, setupScript);
  if (windowId !== null) {
    setCachedWindowId(worktreePath, windowId);
  }
}
