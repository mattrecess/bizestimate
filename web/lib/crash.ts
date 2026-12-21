"use client";
// Shared by app/error.tsx and app/global-error.tsx. A tab left open across a deploy asks for script files the
// new build no longer has (ChunkLoadError): reload once to pick up the new build. Anything else is reported
// (message, stack, path; no user details) to /api/client-error so it can be fixed.
const RELOADED = "bizestimate:chunk-reload";

export function isStaleBuild(e: Error) {
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to fetch dynamically imported module|error loading dynamically imported module/i
    .test(`${e.name} ${e.message}`);
}

export function handleCrash(e: Error & { digest?: string }) {
  try {
    // At most one automatic reload a minute, so a build that really is broken can't reload forever.
    const last = Number(sessionStorage.getItem(RELOADED) || 0);
    if (isStaleBuild(e) && Date.now() - last > 60_000) {
      sessionStorage.setItem(RELOADED, String(Date.now()));
      window.location.reload();
      return;
    }
  } catch { /* storage off */ }
  try {
    fetch("/api/client-error", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ path: location.pathname, message: `${e.name}: ${e.message}`, stack: (e.stack || "").split("\n").slice(0, 12).join("\n"), digest: e.digest }),
    }).catch(() => {});
  } catch { /* ignore */ }
}
