import { STREAM_CDN_ORIGIN } from "./api";
import { condenseRecapSlides, loadRecap, recapLanguages, slidesUpTo } from "./recap";
import { isLongBreak, RECAP_MIN_POSITION, RECAP_MIN_SLIDES } from "./recap-offer";

/**
 * A Recap button outside the player, e.g. next to "Continue watching" on an app's film page: whether the film's recap
 * is worth offering before playback starts, by the same rules as the player's own button (see recap-offer.ts).
 *
 * | Viewer                                       | Recap button      |
 * | -------------------------------------------- | ----------------- |
 * | Not started, or less than 5 minutes in        | no                |
 * | 5 minutes in, with at least 2 slides up to it | yes               |
 * | Last watched 3 or more days ago               | yes, prominently  |
 * | Finished                                     | no                |
 * | No recap for the stream                       | no                |
 *
 * Open it with the player's `openRecapOnStart`, which shows the same slides at the same position.
 */

export type RecapBeforePlayInput = {
  /** Where the viewer will resume, in seconds. */
  position: number;
  /** The viewer finished the film (it starts again from the beginning). */
  completed: boolean;
  /** The film's recap slides up to `position`. */
  slidesSoFar: number;
  /** The viewer last watched `RECAP_RESUME_BREAK_DAYS` or more ago. */
  longBreak: boolean;
};

/** Whether a Recap button shows before playback, and whether prominently. */
export function recapBeforePlay(input: RecapBeforePlayInput): { prominent: boolean } | null {
  if (input.completed || input.position < RECAP_MIN_POSITION) return null;
  if (input.slidesSoFar < RECAP_MIN_SLIDES) return null;
  return { prominent: input.longBreak };
}

export type FindRecapOfferOptions = {
  /** The stream the player will play. */
  streamId: string;
  /** Where the viewer will resume, in seconds (the saved watch progress). */
  position: number;
  /** The viewer finished the film. */
  completed?: boolean;
  /** When the viewer last watched the film, as passed to the player's `lastWatchedAt`. */
  lastWatchedAt?: string | number | Date | null;
  /** The languages the player gets (`preferredSubtitleLanguage`, `preferredAudioLanguage`), so both pick the same recap. */
  preferredSubtitleLanguage?: string;
  preferredAudioLanguage?: string;
  /** The URL of a recap VTT, when the player gets one as `recap`. */
  recap?: string;
  signal?: AbortSignal;
};

export type RecapOfferBeforePlay = {
  prominent: boolean;
  /** How many slides the recap will show (at most 12). */
  slides: number;
  language: string | null;
  title: string | null;
};

/**
 * The film's recap offer before playback, or null. Fetches the recap only from 5 minutes in; any failure means no
 * recap and stays silent.
 */
export async function findRecapOffer(options: FindRecapOfferOptions): Promise<RecapOfferBeforePlay | null> {
  const { streamId, position, completed = false, lastWatchedAt } = options;
  if (recapBeforePlay({ position, completed, slidesSoFar: RECAP_MIN_SLIDES, longBreak: false }) === null) return null;
  const recap = await loadRecap({
    cdnOrigin: STREAM_CDN_ORIGIN,
    streamId,
    url: options.recap,
    languages: recapLanguages(options.preferredSubtitleLanguage, options.preferredAudioLanguage),
    signal: options.signal,
  });
  if (!recap) return null;
  const offer = recapBeforePlay({
    position,
    completed,
    slidesSoFar: slidesUpTo(recap.slides, position).length,
    longBreak: isLongBreak(lastWatchedAt ?? undefined, Date.now()),
  });
  if (!offer) return null;
  return {
    prominent: offer.prominent,
    slides: condenseRecapSlides(recap.slides, position).length,
    language: recap.language,
    title: recap.title,
  };
}
