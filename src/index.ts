#!/usr/bin/env node
import { program } from "commander";
import { close } from "./commands/close.js";
import { completions } from "./commands/completions.js";
import { start } from "./commands/start.js";
import { finish } from "./commands/finish.js";
import { list } from "./commands/list.js";
import { mergeConfig } from "./commands/merge-config.js";
import { open } from "./commands/open.js";
import { refresh } from "./commands/refresh.js";
import { trim } from "./commands/trim.js";
import { isInGitRepo } from "./lib/git.js";

const REPO_OPTIONAL_COMMANDS = new Set(["close", "completions"]);

program
  .name("wt")
  .description("Quickly create and manage Git worktrees with random names")
  .version("0.1.0")
  .hook("preAction", (_thisCommand, actionCommand) => {
    if (REPO_OPTIONAL_COMMANDS.has(actionCommand.name())) return;
    if (!isInGitRepo()) {
      console.error("Error: Not inside a git repository.");
      console.error("Run this command from within a git repository.");
      process.exit(1);
    }
  });

program
  .command("close")
  .description("Close the current Rex session")
  .action(close);

program
  .command("start")
  .description("Start work on a new task, reusing an available worktree or creating a new one")
  .argument("[ref]", "Branch name or commit SHA to base the worktree on (defaults to the repo's default branch)")
  .option("-e, --existing", "Checkout an existing branch instead of creating a new one")
  .option("-b, --branch-name <name>", "Use a custom branch name instead of a random one")
  .option("--no-open", "Run setup inline and print the worktree path without opening a Rex session")
  .action(start);

program
  .command("finish")
  .description("Finish work and release a worktree for reuse")
  .argument("[name]", "Worktree directory name or branch name (defaults to current directory)")
  .option("-f, --force", "Skip prompts, discard changes, and delete the branch")
  .option("-k, --keep-branch", "Keep the branch instead of deleting it")
  .action(finish);

program
  .command("open")
  .description("Open an existing worktree in Rex")
  .argument("<name>", "Worktree directory name or branch name")
  .action(open);

program
  .command("list")
  .description("List worktrees for the current repo")
  .action(list);

program
  .command("trim")
  .description("Remove idle worktrees, keeping the oldest ones")
  .option("-k, --keep <count>", "Total number of worktrees to keep", "5")
  .option("-n, --dry-run", "Show which worktrees would be removed")
  .action(trim);

program
  .command("refresh")
  .description("Rerun the setup script in the current worktree")
  .action(refresh);

program
  .command("merge-config")
  .description("Interactively merge worktree config changes back to the main repo")
  .action(mergeConfig);

program
  .command("completions")
  .description("Generate shell completions")
  .option("-s, --shell <shell>", "Shell type", "fish")
  .action(completions);

function reportError(error: unknown): never {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

program.parseAsync().catch(reportError);
