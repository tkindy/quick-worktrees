import { closeSession, getCurrentSessionId } from "../lib/rex.js";

export function close(): void {
  const sessionId = getCurrentSessionId();
  if (!sessionId) {
    throw new Error("Run wt close from inside a Rex session");
  }

  closeSession(sessionId);
}
