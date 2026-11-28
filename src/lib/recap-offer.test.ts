import { describe, expect, it } from "vitest";
import { isLongBreak, recapOffer, type RecapOfferInput } from "./recap-offer";

const base: RecapOfferInput = {
  position: 40 * 60,
  hasRecap: true,
  slidesSoFar: 6,
  hasSeasonRecap: false,
  paused: false,
  controlsVisible: true,
  finished: false,
  blocked: false,
  resumedAfterBreak: false,
  playedSinceStart: 300,
};

describe("recapOffer", () => {
  it("offers the film's recap 5 minutes in, while the controls show or playback is paused", () => {
    expect(recapOffer(base)).toEqual({ recap: "film", prominent: false });
    expect(recapOffer({ ...base, controlsVisible: false, paused: true })).toEqual({ recap: "film", prominent: false });
  });

  it("not before the film starts, nor in the first 5 minutes", () => {
    expect(recapOffer({ ...base, position: 0, playedSinceStart: null })).toBeNull();
    expect(recapOffer({ ...base, position: 4 * 60 + 59 })).toBeNull();
    expect(recapOffer({ ...base, position: 5 * 60 })).not.toBeNull();
  });

  it("not during normal playback with the controls hidden", () => {
    expect(recapOffer({ ...base, controlsVisible: false })).toBeNull();
  });

  it("not without meaningful content: no recap, or fewer than 2 slides so far", () => {
    expect(recapOffer({ ...base, hasRecap: false })).toBeNull();
    expect(recapOffer({ ...base, slidesSoFar: 1 })).toBeNull();
  });

  it("not once the film is finished, nor while something else owns the screen", () => {
    expect(recapOffer({ ...base, finished: true })).toBeNull();
    expect(recapOffer({ ...base, blocked: true, paused: true })).toBeNull();
  });

  it("prominently when resuming after a long break, for the first 20 seconds, even with the controls hidden", () => {
    const resume = { ...base, resumedAfterBreak: true, controlsVisible: false };
    expect(recapOffer({ ...resume, playedSinceStart: null })).toEqual({ recap: "film", prominent: true });
    expect(recapOffer({ ...resume, playedSinceStart: 12 })).toEqual({ recap: "film", prominent: true });
    expect(recapOffer({ ...resume, playedSinceStart: 25 })).toBeNull();
    expect(recapOffer({ ...resume, playedSinceStart: 25, paused: true })).toEqual({ recap: "film", prominent: false });
  });

  it("the season recap at the start of an episode, prominently at first", () => {
    const episode = { ...base, position: 0, hasRecap: false, slidesSoFar: 0, hasSeasonRecap: true, controlsVisible: false };
    expect(recapOffer({ ...episode, playedSinceStart: null })).toEqual({ recap: "season", prominent: true });
    expect(recapOffer({ ...episode, position: 10, playedSinceStart: 10 })).toEqual({ recap: "season", prominent: true });
    expect(recapOffer({ ...episode, position: 60, playedSinceStart: 60 })).toBeNull();
    expect(recapOffer({ ...episode, position: 60, playedSinceStart: 60, controlsVisible: true })).toEqual({ recap: "season", prominent: false });
    expect(recapOffer({ ...episode, position: 6 * 60, playedSinceStart: 360, paused: true })).toBeNull();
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
