import { mintLiveToken, type LiveCredential } from "./auraLiveKeys.server";
import { liveFailureKind } from "./auraLiveRecovery";
import { withAbort } from "./auraAsync";

/** A minted token is not readiness. Try real setup on every permitted fallback credential. */
export async function probeLiveReadiness(credentials: LiveCredential[], setup: unknown, signal: AbortSignal, open: (token: string, signal: AbortSignal) => Promise<string>, mint = mintLiveToken): Promise<string> {
  const failures: string[] = [];
  for (const credential of credentials) {
    signal.throwIfAborted();
    const result = await withAbort(mint([credential], setup, signal), signal);
    signal.throwIfAborted();
    if (result.fatal) throw new Error("Google rejected Live's session configuration");
    if (!result.token) { failures.push(`${credential.slot}: token unavailable`); continue; }
    const opened = await withAbort(open(result.token, signal), signal);
    if (opened === "ok") return `voice session opened on ${credential.slot}`;
    // Never leak upstream text or ephemeral tokens in health records.
    const closeCode = Number(opened.match(/closed (\d+)/)?.[1] ?? 1006);
    const failure = liveFailureKind(closeCode, opened);
    failures.push(`${credential.slot}: ${failure}`);
    if (failure === "fatal") throw new Error("Live socket rejected the session configuration");
  }
  throw new Error(`No Live credential opened a session (${failures.join("; ")})`);
}