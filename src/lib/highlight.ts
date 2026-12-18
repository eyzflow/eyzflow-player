import { SIGNAL_END_SLACK_S, type StreamSignal } from "./stream-signals";

/**
 * `playback: "highlight"`: the player plays only the stream's highlight (its most catchy part, marked in Stream →
 * Signals), e.g. as a muted preview. The seek bar covers only the highlight; at its end playback pauses, or starts
 * the highlight again when the player loops. A stream without a highlight plays like any other.
 */
export type PlaybackMode = "full" | "highlight";

/** Further than this before the highlight's start counts as outside it (a seek with the arrow keys, say). */
export const HIGHLIGHT_START_SLACK_S = 0.5;

/** What playback should do at `time` while only the highlight plays. */
export type HighlightStep = "play" | "toStart" | "end";

export function highlightStep(highlight: Pick<StreamSignal, "start" | "end">, time: number): HighlightStep {
  if (!Number.isFinite(time)) return "play";
  if (time < highlight.start - HIGHLIGHT_START_SLACK_S) return "toStart";
  if (time >= highlight.end - SIGNAL_END_SLACK_S) return "end";
  return "play";
}

/** The seek bar's view of the highlight: positions from its start, its length as the duration. */
export function highlightView(
  highlight: Pick<StreamSignal, "start" | "end">,
  position: { currentTime: number; duration: number; buffered: number },
): { currentTime: number; duration: number; buffered: number } {
  const length = Math.max(0, highlight.end - highlight.start);
  const clamp = (t: number) => Math.min(length, Math.max(0, t - highlight.start));
  return { currentTime: clamp(position.currentTime), duration: length, buffered: clamp(position.buffered) };
}

/** A position on the highlight's seek bar as a position in the stream. */
export function highlightToStream(highlight: Pick<StreamSignal, "start" | "end">, time: number): number {
  const length = Math.max(0, highlight.end - highlight.start);
  return highlight.start + Math.min(length, Math.max(0, time));
}
