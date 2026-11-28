import { describe, expect, it } from "vitest";
import { isLongBreak, recapOffer, type RecapOfferInput } from "./recap-offer";

const base: RecapOfferInput = {
  position: 40 * 60,
  hasRecap: true,
  slidesSoFar: 6,
  hasSeasonRecap: false,
  finished: false,
  blocked: false,
  skipShowing: false,
  resumed: false,
  resumedAfterBreak: false,
  playedSinceStart: 300,
};

describe("recapOffer", () => {
  it("offers the film's recap in the control bar 5 minutes in, with no button over the video", () => {
    expect(recapOffer(base)).toEqual({ recap: "film", button: false, prominent: false });
  });

  it("not before the film starts, nor in the first 5 minutes", () => {
    expect(recapOffer({ ...base, position: 0, playedSinceStart: null })).toBeNull();
    expect(recapOffer({ ...base, position: 4 * 60 + 59 })).toBeNull();
    expect(recapOffer({ ...base, position: 5 * 60 })).not.toBeNull();
  });

  it("not without meaningful content: no recap, or fewer than 2 slides so far", () => {
    expect(recapOffer({ ...base, hasRecap: false })).toBeNull();
    expect(recapOffer({ ...base, slidesSoFar: 1 })).toBeNull();
  });

  it("not once the film is finished, nor while something else owns the screen", () => {
    expect(recapOffer({ ...base, finished: true })).toBeNull();
    expect(recapOffer({ ...base, blocked: true })).toBeNull();
  });

  it("with the button over the video for the first 20 seconds after a resume, then in the control bar only", () => {
    const resume = { ...base, resumed: true };
    expect(recapOffer({ ...resume, playedSinceStart: null })).toEqual({ recap: "film", button: true, prominent: false });
    expect(recapOffer({ ...resume, playedSinceStart: 12 })).toEqual({ recap: "film", button: true, prominent: false });
    expect(recapOffer({ ...resume, playedSinceStart: 25 })).toEqual({ recap: "film", button: false, prominent: false });
  });

  it("prominently when the resume comes after a long break", () => {
    const resume = { ...base, resumed: true, resumedAfterBreak: true };
    expect(recapOffer({ ...resume, playedSinceStart: 5 })).toEqual({ recap: "film", button: true, prominent: true });
    expect(recapOffer({ ...resume, playedSinceStart: 25 })).toEqual({ recap: "film", button: false, prominent: false });
  });

  it("no button over the video while a skip button shows there; the control bar keeps the icon", () => {
    expect(recapOffer({ ...base, resumed: true, skipShowing: true })).toEqual({ recap: "film", button: false, prominent: false });
  });

  it("the season recap at the start of an episode, with the button at first, then in the control bar for 5 minutes", () => {
    const episode = { ...base, position: 0, hasRecap: false, slidesSoFar: 0, hasSeasonRecap: true };
    expect(recapOffer({ ...episode, playedSinceStart: null })).toEqual({ recap: "season", button: true, prominent: true });
    expect(recapOffer({ ...episode, position: 10, playedSinceStart: 10 })).toEqual({ recap: "season", button: true, prominent: true });
    expect(recapOffer({ ...episode, position: 60, playedSinceStart: 60 })).toEqual({ recap: "season", button: false, prominent: false });
    expect(recapOffer({ ...episode, position: 6 * 60, playedSinceStart: 360 })).toBeNull();
  });
});

describe("isLongBreak", () => {
  const now = Date.parse("2026-11-28T12:00:00Z");
  it("is true from 3 days on, for dates, ISO strings and milliseconds", () => {
    expect(isLongBreak("2026-11-25T12:00:00Z", now)).toBe(true);
    expect(isLongBreak(new Date("2026-11-20T00:00:00Z"), now)).toBe(true);
    expect(isLongBreak(Date.parse("2026-11-26T12:00:00Z"), now)).toBe(false);
  });
  it("is false without a date or for a bad one", () => {
    expect(isLongBreak(undefined, now)).toBe(false);
    expect(isLongBreak("soon", now)).toBe(false);
  });
});
