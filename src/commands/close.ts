import { closeSession } from "../lib/rex.js";

export function close(): void {
  const sessionId = process.env.REX_SESSION;
  if (!sessionId) {
    throw new Error("Run wt close from inside a Rex session");
  }

  closeSession(sessionId);
}
