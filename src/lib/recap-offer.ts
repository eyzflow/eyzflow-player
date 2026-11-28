/**
 * When the player offers a recap, and how. Wherever a recap is offered, a Recap icon sits in the control bar beside the
 * other icon buttons (and shows and hides with it). Right after a resume or at the start of an episode, a Recap button
 * also shows over the video for a short while, shaped like the Skip intro button:
 *
 * | Moment                                                   | Control bar icon | Button over the video          |
 * | -------------------------------------------------------- | ---------------- | ------------------------------ |
 * | Film not started, or less than 5 minutes in               | no               | no                             |
 * | 5 minutes in, with at least 2 slides up to here           | yes              | no                             |
 * | Resuming there (first 20 s)                               | yes              | yes                            |
 * | Resuming after several days (first 20 s)                  | yes              | yes, prominently               |
 * | Start of an episode with a season recap (first 5 min)     | yes (season)     | first 20 s, prominently        |
 * | Film finished (ended, end screen)                         | no               | no                             |
 * | No recap for the stream                                   | no               | no                             |
 * | An ad, casting, the app's overlay, an open recap          | no               | no                             |
 * | A skip button showing                                     | yes              | no                             |
 */

/** Seconds into the film before its own recap is offered. */
export const RECAP_MIN_POSITION = 5 * 60;
/** Slides up to the position a recap needs to be worth offering. */
export const RECAP_MIN_SLIDES = 2;
/** For this many seconds after playback starts (a resume, an episode's start), the button over the video shows. */
export const RECAP_PROMINENT_SECONDS = 20;
/** Days since the viewer last watched from which a resume counts as "after a long break". */
export const RECAP_RESUME_BREAK_DAYS = 3;

export type RecapOfferInput = {
  /** Seconds into the film. */
  position: number;
  /** The film's own recap was found. */
  hasRecap: boolean;
  /** Its slides up to `position`. */
  slidesSoFar: number;
  /** A season recap (the episodes before) was found. */
  hasSeasonRecap: boolean;
  /** Ended, or the end screen shows. */
  finished: boolean;
  /** Something else owns the screen: loading, an error, an ad, casting, the app's overlay, an open recap. */
  blocked: boolean;
  /** A skip button shows over the video, where the Recap button would go. */
  skipShowing: boolean;
  /** Playback started away from the beginning (`startTime`): the viewer is resuming. */
  resumed: boolean;
  /** The viewer is resuming after `RECAP_RESUME_BREAK_DAYS` or more. */
  resumedAfterBreak: boolean;
  /** Seconds played since playback started on this load; null before it starts. */
  playedSinceStart: number | null;
};

/**
 * Which recap is offered now; `button`: the Recap button over the video shows too, `prominent`: in the accent colour
 * ("Catch up on the story", "Previously"). Null: no recap is offered, not even in the control bar.
 */
export type RecapOffer = { recap: "film" | "season"; button: boolean; prominent: boolean } | null;

/** Whether a recap is offered now, for which recap, and whether with the button over the video. */
export function recapOffer(input: RecapOfferInput): RecapOffer {
  const { position, playedSinceStart } = input;
  if (input.blocked || input.finished) return null;
  const early = playedSinceStart === null || playedSinceStart < RECAP_PROMINENT_SECONDS;
  const button = early && !input.skipShowing;

  // The start of an episode: the season so far.
  if (position < RECAP_MIN_POSITION) {
    if (!input.hasSeasonRecap) return null;
    return { recap: "season", button, prominent: button };
  }

  if (!input.hasRecap || input.slidesSoFar < RECAP_MIN_SLIDES) return null;
  const resumeButton = button && input.resumed;
  return { recap: "film", button: resumeButton, prominent: resumeButton && input.resumedAfterBreak };
}

/** Whether `lastWatchedAt` lies `RECAP_RESUME_BREAK_DAYS` or more before `now`. False for a missing or odd date. */
export function isLongBreak(lastWatchedAt: string | number | Date | undefined, now: number): boolean {
  if (lastWatchedAt === undefined || lastWatchedAt === null) return false;
  const at = lastWatchedAt instanceof Date ? lastWatchedAt.getTime() : new Date(lastWatchedAt).getTime();
  if (!Number.isFinite(at)) return false;
  return now - at >= RECAP_RESUME_BREAK_DAYS * 24 * 60 * 60 * 1000;
}
