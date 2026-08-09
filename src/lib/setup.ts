import { execSync } from "node:child_process";

export function runSetupScript(worktreePath: string, setupScript: string): void {
  execSync(`/bin/bash -c ${JSON.stringify(setupScript)}`, {
    cwd: worktreePath,
    stdio: "inherit",
  });
}
