/**
 * Autoplay that survives the browsers' rules: they refuse to start a video with sound before the viewer has interacted
 * with the page (NotAllowedError), but let it start muted. So: play with sound; if that is refused, play muted and tell
 * the caller, which offers the viewer a "Turn sound on" button.
 */
export type AutoplayResult = "sound" | "muted" | "blocked";

function isNotAllowed(err: unknown): boolean {
  return (err as { name?: unknown } | null)?.name === "NotAllowedError";
}

export async function startPlayback(video: HTMLMediaElement): Promise<AutoplayResult> {
  try {
    await video.play();
    return video.muted ? "muted" : "sound";
  } catch (err) {
    // Anything but the autoplay rule (an interrupted load, say) is not ours to work around.
    if (!isNotAllowed(err) || video.muted) return "blocked";
  }
  video.muted = true;
  try {
    await video.play();
    return "muted";
  } catch {
    video.muted = false;
    return "blocked";
  }
}

const LABELS: Record<string, string> = {
  en: "Turn sound on",
  de: "Ton einschalten",
  fr: "Activer le son",
  nl: "Geluid aanzetten",
};

/** The "Turn sound on" button's text in the viewer's language (en, de, fr, nl; English otherwise). */
export function unmuteLabel(language?: string | null): string {
  const lang = (language ?? (typeof navigator !== "undefined" ? navigator.language : "en")).toLowerCase().split("-")[0];
  return LABELS[lang] ?? LABELS.en;
}
