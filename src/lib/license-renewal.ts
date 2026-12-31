/** Shaka's EXPIRED: every key of the DRM licence has run out. */
export const LICENSE_EXPIRED_CODE = 6014;
/** A licence that runs out this soon after a renewal is not renewed again: the next one would run out as fast. */
export const MIN_RENEWED_MS = 10_000;

/** What to do about an expiry: renew now, when the viewer goes on, nothing (already on it), or show the error. */
export type ExpiryStep = "renew" | "wait" | "ignore" | "fail";

/**
 * Where a stream's DRM licence stands (EYF-1176). A licence lasts a few hours, also while the film is paused; a new
 * one comes from loading the stream again where it was. A paused film waits for the viewer, so a forgotten tab doesn't
 * ask for a licence every few hours.
 */
export class LicenseRenewal {
  private phase: "valid" | "expired" | "loading" | "settling" | "off" = "valid";
  private renewedAt: number | null = null;
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  /** The licence ran out; `playing` is whether the film is (meant to be) playing. */
  expire(playing: boolean): ExpiryStep {
    if (this.phase === "off" || this.phase === "settling") return "fail";
    if (this.phase === "expired" || this.phase === "loading") return "ignore";
    if (this.renewedAt !== null && this.now() - this.renewedAt < MIN_RENEWED_MS) return "fail";
    this.phase = "expired";
    return playing ? "renew" : "wait";
  }

  /** The licence ran out and waits for the viewer to go on. */
  get waiting(): boolean {
    return this.phase === "expired";
  }

  /** The stream is loading again: its events are not the viewer's. */
  get renewing(): boolean {
    return this.phase === "loading" || this.phase === "settling";
  }

  begin(): void {
    this.phase = "loading";
  }

  /** The stream loaded again; an expiry from now on is the new licence's. */
  loaded(): void {
    if (this.phase === "loading") this.phase = "settling";
  }

  done(): void {
    if (!this.renewing) return;
    this.phase = "valid";
    this.renewedAt = this.now();
  }

  /** Playback ended for good (an error, a limit): nothing is renewed any more. */
  stop(): void {
    this.phase = "off";
  }
}

/**
 * The licence server refused the viewer (403: the rental ended, no entitlement), as opposed to a request that failed
 * or a token that ran out (401), which can be tried again. Shaka wraps the HTTP error (1001) in its licence error
 * (6007): data [uri, status, …].
 */
export function licenceRefused(err: unknown): boolean {
  const e = err as { code?: unknown; data?: unknown } | null | undefined;
  if (e?.code !== 6007 || !Array.isArray(e.data)) return false;
  return e.data.some((inner) => {
    const http = inner as { code?: unknown; data?: unknown } | null;
    return http?.code === 1001 && Array.isArray(http.data) && http.data[1] === 403;
  });
}

/** Shown (and given to `onError`) when a renewal is refused. Apps can tell it from errors worth a retry. */
export const ACCESS_ENDED_MESSAGE = "Your access to this video has ended.";
