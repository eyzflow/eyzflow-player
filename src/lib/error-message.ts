/** The name viewers see in the player's own messages. */
export const PLAYER_NAME = "EYZFlow Player";

const GENERIC = "Playback failed.";

/**
 * Text for the error screen and `onError`. Shaka's compiled build sets every
 * error's message to "Shaka Error <code>", so a coded error shows only our name
 * and the code, and a message that names Shaka is never passed on.
 */
export function playbackErrorMessage(err: unknown): string {
  const e = err as { code?: unknown; message?: unknown } | null | undefined;
  if ((typeof e?.code === "number" || typeof e?.code === "string") && e.code) {
    return `${PLAYER_NAME} error ${e.code}`;
  }
  const message = typeof e?.message === "string" ? e.message.trim() : "";
  if (!message || /shaka/i.test(message)) return GENERIC;
  return message;
}

const MEDIA_ERRORS: Record<number, string> = { 1: "MEDIA_ERR_ABORTED", 2: "MEDIA_ERR_NETWORK", 3: "MEDIA_ERR_DECODE", 4: "MEDIA_ERR_SRC_NOT_SUPPORTED" };

/**
 * What the browser itself said, from a Shaka error's `data`: for a media element error (3016) the element's error code,
 * the platform's extended code and its message ("media 3 MEDIA_ERR_DECODE, extended -12927: …"); otherwise the data's
 * plain values. Null when there is nothing beyond the code. For logs and analytics, not for viewers.
 */
export function playbackErrorDetail(err: unknown): string | null {
  const e = err as { code?: unknown; data?: unknown } | null | undefined;
  const data = Array.isArray(e?.data) ? e.data : [];
  if (e?.code === 3016) {
    const [mediaCode, extended, message] = data;
    const parts = [
      typeof mediaCode === "number" ? `media ${mediaCode}${MEDIA_ERRORS[mediaCode] ? ` ${MEDIA_ERRORS[mediaCode]}` : ""}` : null,
      typeof extended === "number" || typeof extended === "string" ? `extended ${extended}` : null,
      typeof message === "string" && message.trim() ? message.trim() : null,
    ].filter(Boolean);
    return parts.length ? parts.join(", ").slice(0, 240) : null;
  }
  const plain = data.filter((v) => typeof v === "string" || typeof v === "number" || typeof v === "boolean").map(String);
  return plain.length ? plain.join(", ").slice(0, 240) : null;
}

/** The error screen's text with the browser's own detail after it, as `onError` gets it. */
export function playbackErrorReport(err: unknown): string {
  const detail = playbackErrorDetail(err);
  const message = playbackErrorMessage(err);
  return detail ? `${message} (${detail})` : message;
}
