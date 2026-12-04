# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run build    # Compile TypeScript to dist/
npm run dev      # Run directly with tsx (no build step)
```

## Architecture

CLI tool (`wt`) for quickly creating git worktrees with random nature-themed names.

**Entry point:** `src/index.ts` - Uses Commander.js, single command that accepts optional `[ref]` argument

**Flow:**
1. `commands/start.ts` - Main logic: creates or reuses a worktree and opens its Rex session
2. `lib/git.ts` - Git operations via `execSync` (repo root, create worktree with `--detach`)
3. `lib/names.ts` - Random word selection from 100-word nature vocabulary
4. `lib/config.ts` - Loads optional `wt.json` from repo root for setup scripts and copy paths
5. `lib/copy.ts` - Copies configured paths from source repo to new worktree
6. `lib/rex.ts` - Creates a separate Rex session per worktree, runs setup if configured, and selects the session in the Rex app when available
7. `lib/setup.ts` - Runs the configured setup script inline (used by `wt refresh` and `wt start --no-open`)

Put the `rex` CLI on PATH and enable Remote Control in Rex for automatic session selection.

**Non-interactive use:** `wt start --no-open` runs the setup script inline and prints the worktree path as the last line of stdout. Pair with `wt finish --force` for cleanup without prompts.

**Trimming:** `wt trim [--keep N]` removes idle (available) worktrees, newest first by creation time, until N (default 5) remain. In-use worktrees are never removed.

**Worktree naming:** `{repo-name}-{random-word}` placed in parent directory of current repo

**Optional config:** Repos can have `wt.json` with `scripts.setup` to run in a new worktree session and `copyPaths` array for files/directories to copy (e.g., `.idea`, `.claude`)

## Guidelines

When adding, editing, or removing CLI commands, update the shell completions in `commands/completions.ts` to reflect those changes.

After making some changes, commit them. Use concise commit messages and NEVER reference yourself as an author, committer, etc. in the commit trailers.
