import { createHash, timingSafeEqual } from "node:crypto";
import { getRequest, useSession } from "@tanstack/react-start/server";

export const ACCESS_MAX_AGE = 60 * 60 * 24;
export function accessDisabled() {
  return process.env["OWNER_ACCESS_DISABLED"] === "true";
}
export function passwordVersion(password: string) {
  return createHash("sha256").update(password, "utf8").digest("hex");
}
export function matchesAccessPassword(candidate: string, expected: string | undefined) {
  if (!expected || expected.length < 12 || candidate.length > 512) return false;
  return timingSafeEqual(
    Buffer.from(passwordVersion(candidate), "hex"),
    Buffer.from(passwordVersion(expected), "hex"),
  );
}
export function validAccessVersion(version: unknown, password: string | undefined) {
  if (
    typeof version !== "string" ||
    !/^[a-f0-9]{64}$/.test(version) ||
    !password ||
    password.length < 12
  )
    return false;
  return timingSafeEqual(
    Buffer.from(version, "hex"),
    Buffer.from(passwordVersion(password), "hex"),
  );
}
function config() {
  const secret = process.env["OWNER_SESSION_SECRET"];
  if (!secret || secret.length < 32) return null;
  return {
    password: secret,
    name: "aura-access-v1",
    maxAge: ACCESS_MAX_AGE,
    cookie: {
      httpOnly: true,
      secure: true,
      sameSite: "none" as const,
      partitioned: true,
      path: "/",
    },
  };
}
export function sameOriginAccessRequest() {
  const request = getRequest();
  const origin = request.headers.get("origin");
  return !!origin && origin === new URL(request.url).origin;
}
export async function accessStatus() {
  if (accessDisabled()) return { unlocked: true, enabled: false, configured: true };
  const cfg = config();
  const password = process.env["OWNER_ACCESS_PASSWORD"];
  const configured = !!cfg && !!password && password.length >= 12;
  if (!configured || !cfg) return { unlocked: false, enabled: true, configured: false };
  try {
    const session = await useSession<{ passwordVersion?: string }>(cfg);
    return {
      unlocked: validAccessVersion(session.data.passwordVersion, password),
      enabled: true,
      configured: true,
    };
  } catch {
    return { unlocked: false, enabled: true, configured: true };
  }
}
export async function unlockAccess(password: string) {
  if (!sameOriginAccessRequest())
    return { ok: false, message: "Please open this website in its own tab and try again." };
  const cfg = config();
  const expected = process.env["OWNER_ACCESS_PASSWORD"];
  if (!cfg || !expected || expected.length < 12)
    return {
      ok: false,
      message: "Access password is not configured yet. The website remains locked.",
    };
  if (!matchesAccessPassword(password, expected))
    return { ok: false, message: "Incorrect password. Please try again." };
  const session = await useSession<{ passwordVersion?: string }>(cfg);
  await session.update({ passwordVersion: passwordVersion(expected) });
  return { ok: true, message: "" };
}
export async function lockAccess() {
  if (!sameOriginAccessRequest()) return { ok: false };
  const cfg = config();
  if (cfg) {
    const session = await useSession(cfg);
    await session.clear();
  }
  return { ok: true };
}
/** Assets and externally authenticated integrations retain their existing behavior. */
export function accessExemptPath(path: string) {
  return (
    path === "/access" ||
    path.startsWith("/_serverFn/") ||
    path.startsWith("/api/public/") ||
    path.startsWith("/api/oauth/") ||
    path === "/api/mcp/callback" ||
    path.startsWith("/@") ||
    path.startsWith("/src/") ||
    path.startsWith("/node_modules/") ||
    path.startsWith("/assets/") ||
    path.startsWith("/__") ||
    /\.(?:js|css|map|png|jpg|jpeg|svg|ico|webp|woff2?|webmanifest|txt|xml)$/.test(path)
  );
}
