/** The app's current `Authorization` value for the viewer ("Bearer <token>"); null or undefined when it has none. */
export type GetAuthorization = () => string | null | undefined | Promise<string | null | undefined>;

/** An app that never answers must not hold up a licence request: after this, the last known value is used. */
export const AUTHORIZATION_TIMEOUT_MS = 10_000;
/** How often the value is asked for again while a stream is open, for the requests that can't wait for it. */
export const AUTHORIZATION_REFRESH_MS = 60_000;

/**
 * The viewer's authorization for every request the player makes. It starts as `drmAuthorizationKey`; with the app's
 * `getAuthorization` it stays current, so a film that was paused for hours doesn't ask with a token that ran out
 * (EYF-1176). `refresh` asks the app; `current` is the newest value known, for requests that go out as a page closes.
 */
export class ViewerAuthorization {
  private key: string | undefined;
  private value: string | undefined;
  private source: GetAuthorization | undefined;
  private pending: Promise<boolean> | null = null;
  private readonly timeoutMs: number;

  constructor(timeoutMs = AUTHORIZATION_TIMEOUT_MS) {
    this.timeoutMs = timeoutMs;
  }

  /** The app's props. Another `key` replaces the value; the same one keeps a newer value the app already gave. */
  update(key: string | undefined, source?: GetAuthorization): void {
    this.source = source;
    if (key === this.key) return;
    this.key = key;
    this.value = key;
    this.pending = null;
  }

  get current(): string | undefined {
    return this.value;
  }

  /**
   * Asks the app for the current value. False when it could not answer (it failed or took too long): the last known
   * value stays, and may have run out. Calls at the same time share one question. Never rejects.
   */
  refresh(): Promise<boolean> {
    if (!this.source || !this.key) return Promise.resolve(true);
    if (this.pending) return this.pending;
    const asked: Promise<boolean> = this.ask(this.source, this.key).finally(() => {
      if (this.pending === asked) this.pending = null;
    });
    this.pending = asked;
    return asked;
  }

  private async ask(source: GetAuthorization, key: string): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const value = await Promise.race([
        Promise.resolve().then(source),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("getAuthorization took too long")), this.timeoutMs);
        }),
      ]);
      // No value (signed out): the last one stays, and the server decides about it. When the viewer changed meanwhile,
      // the answer was for the one before.
      if (value && key === this.key) this.value = value;
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}
