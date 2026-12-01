import type { ShakaGlobal } from "./shaka-types";

let cached: ShakaGlobal | null = null;

function coerceShakaModule(mod: unknown): ShakaGlobal | null {
  if (!mod || typeof mod !== "object") return null;
  const m = mod as Record<string, unknown>;
  for (const root of [m.default, m]) {
    if (!root || typeof root !== "object") continue;
    const r = root as Record<string, unknown>;
    const poly = r.polyfill as { installAll?: unknown } | undefined;
    if (typeof r.Player === "function" && poly && typeof poly.installAll === "function") {
      return r as unknown as ShakaGlobal;
    }
  }
  return null;
}

/**
 * Shaka's polyfills, once per page, before any player exists or any DRM query runs. Safari's FairPlay with several keys
 * (one per quality tier and one for audio, as our streams are packaged) only plays on the legacy WebKit path, and only
 * when it is installed right after installAll(): otherwise installAll's EME patches replace requestMediaKeySystemAccess
 * after the Apple patch, Safari gets native MediaKeys the patched setMediaKeys rejects, only one key is ever requested
 * and playback ends in 3016 "Media failed to decode" (Axinom, "FairPlay multi-key in Safari with Shaka Player").
 * PatchedMediaKeysApple is a no-op outside Safari (no window.WebKitMediaKeys).
 */
let polyfillsInstalled = false;
export function installPolyfills(shaka: ShakaGlobal): void {
  if (polyfillsInstalled) return;
  polyfillsInstalled = true;
  shaka.polyfill.installAll();
  shaka.polyfill.PatchedMediaKeysApple?.install(true);
}

export async function loadShaka(): Promise<ShakaGlobal> {
  if (typeof window === "undefined") throw new Error("loadShaka is browser-only");
  if (cached) return cached;

  const attempts: Array<() => Promise<unknown>> = [
    () => import("shaka-player/dist/shaka-player.compiled.js"),
    () => import("shaka-player"),
  ];

  for (const attempt of attempts) {
    try {
      const mod = await attempt();
      const shaka = coerceShakaModule(mod);
      if (shaka) {
        installPolyfills(shaka);
        cached = shaka;
        return cached;
      }
    } catch {
      // try next
    }
  }

  const w = window as Window & { shaka?: ShakaGlobal };
  if (w.shaka?.Player) {
    installPolyfills(w.shaka);
    cached = w.shaka;
    return cached;
  }

  throw new Error("Player library failed to initialize");
}
