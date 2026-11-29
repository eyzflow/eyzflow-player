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
 * Whether this recap may play moments of the film: asked for, not with ads (an ad SDK watching the playhead could
 * start a break), and not when the viewer asked for reduced motion. A season recap plays only when its slides name the
 * episodes their moments are in (`episodeMoments`, EYF-542); older season recaps keep their stills.
 */
export function recapPlaysVideo(input: { media: RecapMedia; season: boolean; episodeMoments?: boolean; ads: boolean; reducedMotion: boolean }): boolean {
  if (input.season && !input.episodeMoments) return false;
  return input.media === "video" && !input.ads && !input.reducedMotion;
}

/** Whether a season recap's slides name the episodes their moments are in, so they can be played (`&s=` with `#t`). */
export function recapHasEpisodeMoments(slides: Pick<RecapSlide, "stream" | "ownMoment">[]): boolean {
  return slides.some((slide) => slide.ownMoment && !!slide.stream);
}

/**
 * The part of an earlier episode a season recap's slide plays: its moment in that episode, for as long as the slide
 * shows and a second more. The viewer's position does not limit it (it is another episode, already watched). Null
 * keeps the still: no episode named, or no moment of its own.
 */
export function episodeMoment(slide: Pick<RecapSlide, "at" | "ownMoment" | "stream">, slideSeconds: number): (RecapVideoMoment & { stream: string }) | null {
  if (!slide.stream) return null;
  const moment = recapVideoMoment(slide, slideSeconds, Number.POSITIVE_INFINITY);
  return moment ? { ...moment, stream: slide.stream } : null;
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
