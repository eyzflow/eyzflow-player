import type { AudioOption } from "./media-tracks";
import { matchesLanguage } from "./playback-preferences";
import type { RecapSlide } from "./recap";

/**
 * Recap with video (`recapVideo`): a slide plays its own moment of the film on the front photo instead of the still,
 * from the main stream, muted. The still shows first and the video fades in over it once a frame of it is on screen.
 */

/** How the recap shows its slides: stills, or the film's moments over them. */
export type RecapMedia = "image" | "video";

/** A slide's moment plays from `from` and stops at `until` (film seconds). */
export type RecapVideoMoment = { from: number; until: number };

/** A moment ends this long before the viewer's position, so the recap never plays into what comes next. */
export const RECAP_VIDEO_MARGIN_SECONDS = 1;

/** The shortest moment worth playing; a shorter one keeps its still. */
export const RECAP_VIDEO_MIN_SECONDS = 2;

/**
 * The part of the film a slide plays: from its own moment for as long as the slide shows (and a second more, so it
 * never runs dry before the next slide lands), never past the viewer's position. Null keeps the still: a slide without
 * its own `#t` (it would repeat the slide before), or one too close to where the viewer is.
 */
export function recapVideoMoment(
  slide: Pick<RecapSlide, "at" | "ownMoment">,
  slideSeconds: number,
  viewerPosition: number,
): RecapVideoMoment | null {
  if (!slide.ownMoment || !Number.isFinite(slide.at) || slide.at < 0) return null;
  const until = Math.min(slide.at + slideSeconds + 1, viewerPosition - RECAP_VIDEO_MARGIN_SECONDS);
  if (until - slide.at < RECAP_VIDEO_MIN_SECONDS) return null;
  return { from: slide.at, until };
}

/**
 * Whether this recap may play moments of the film: asked for, about this film (a season recap's moments are other
 * episodes'), not with ads (an ad SDK watching the playhead could start a break), and not when the viewer asked for
 * reduced motion.
 */
export function recapPlaysVideo(input: { media: RecapMedia; season: boolean; ads: boolean; reducedMotion: boolean }): boolean {
  return input.media === "video" && !input.season && !input.ads && !input.reducedMotion;
}

/**
 * The audio the recap's moments play in: the app's audio language (`preferredAudioLanguage`) when the stream has it and
 * it is not already playing, with the viewer's own audio to switch back to when the recap closes. Null: nothing to switch.
 */
export function recapAudioSwitch(
  options: AudioOption[],
  active: AudioOption | null,
  language: string | null | undefined,
): { to: AudioOption; back: AudioOption } | null {
  if (!language || !active || matchesLanguage(active.language, language)) return null;
  const to = options.find((o) => matchesLanguage(o.language, language));
  return to ? { to, back: active } : null;
}
