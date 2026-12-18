import { describe, expect, it } from "vitest";
import { highlightStep, highlightToStream, highlightView } from "./highlight";

const highlight = { start: 750, end: 825 };

describe("highlightStep", () => {
  it("plays inside the highlight", () => {
    expect(highlightStep(highlight, 750)).toBe("play");
    expect(highlightStep(highlight, 800)).toBe("play");
    expect(highlightStep(highlight, 749.8)).toBe("play");
  });

  it("goes back to the start from before it", () => {
    expect(highlightStep(highlight, 0)).toBe("toStart");
    expect(highlightStep(highlight, 749)).toBe("toStart");
  });

  it("ends at its end, a moment early, and past it", () => {
    expect(highlightStep(highlight, 824.8)).toBe("end");
    expect(highlightStep(highlight, 825)).toBe("end");
    expect(highlightStep(highlight, 4000)).toBe("end");
  });

  it("does nothing without a time", () => {
    expect(highlightStep(highlight, Number.NaN)).toBe("play");
  });
});

describe("highlightView", () => {
  it("counts from the highlight's start, with its length as the duration", () => {
    expect(highlightView(highlight, { currentTime: 780, duration: 5400, buffered: 800 })).toEqual({ currentTime: 30, duration: 75, buffered: 50 });
  });

  it("keeps positions inside the highlight", () => {
    expect(highlightView(highlight, { currentTime: 10, duration: 5400, buffered: 5000 })).toEqual({ currentTime: 0, duration: 75, buffered: 75 });
  });
});

describe("highlightToStream", () => {
  it("maps a seek bar position into the stream, inside the highlight", () => {
    expect(highlightToStream(highlight, 30)).toBe(780);
    expect(highlightToStream(highlight, -5)).toBe(750);
    expect(highlightToStream(highlight, 500)).toBe(825);
  });
});
