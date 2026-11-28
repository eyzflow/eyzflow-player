import { afterEach, describe, expect, it, vi } from "vitest";
import { findRecapOffer, recapBeforePlay, type RecapBeforePlayInput } from "./recap-before-play";

const base: RecapBeforePlayInput = { position: 20 * 60, completed: false, slidesSoFar: 5, longBreak: false };

describe("recapBeforePlay", () => {
  it("offers the recap from 5 minutes in with at least 2 slides up to there", () => {
    expect(recapBeforePlay(base)).toEqual({ prominent: false });
    expect(recapBeforePlay({ ...base, position: 5 * 60, slidesSoFar: 2 })).toEqual({ prominent: false });
  });

  it("not before the film starts, nor in the first 5 minutes", () => {
    expect(recapBeforePlay({ ...base, position: 0 })).toBeNull();
    expect(recapBeforePlay({ ...base, position: 4 * 60 + 59 })).toBeNull();
  });

  it("not without meaningful recap content", () => {
    expect(recapBeforePlay({ ...base, slidesSoFar: 1 })).toBeNull();
    expect(recapBeforePlay({ ...base, slidesSoFar: 0 })).toBeNull();
  });

  it("not once the film is finished", () => {
    expect(recapBeforePlay({ ...base, completed: true })).toBeNull();
  });

  it("prominently after a long break", () => {
    expect(recapBeforePlay({ ...base, longBreak: true })).toEqual({ prominent: true });
  });
});

const vtt = [
  "WEBVTT",
  "",
  "00:00.000 --> 00:10.000",
  "a.jpg#t=60",
  "One",
  "Body",
  "",
  "00:10.000 --> 00:20.000",
  "b.jpg#t=600",
  "Two",
  "Body",
  "",
  "00:20.000 --> 00:30.000",
  "c.jpg#t=3000",
  "Three",
  "Body",
].join("\n");

function mockCdn() {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith("/recaps/index.json")) {
      return new Response(JSON.stringify({ version: 1, recaps: [{ language: "de", title: "Luz", url: "r/recap.de.vtt" }] }));
    }
    if (url.endsWith("recap.de.vtt")) return new Response(vtt);
    return new Response("", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("findRecapOffer", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("counts the slides up to the position", async () => {
    mockCdn();
    expect(await findRecapOffer({ streamId: "s1", position: 20 * 60, preferredSubtitleLanguage: "de" })).toEqual({
      prominent: false,
      slides: 2,
      language: "de",
      title: "Luz",
    });
  });

  it("is prominent when last watched 3 or more days ago", async () => {
    mockCdn();
    const lastWatchedAt = new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString();
    expect((await findRecapOffer({ streamId: "s1", position: 20 * 60, lastWatchedAt }))?.prominent).toBe(true);
  });

  it("fetches nothing under 5 minutes or once finished", async () => {
    const fetchMock = mockCdn();
    expect(await findRecapOffer({ streamId: "s1", position: 60 })).toBeNull();
    expect(await findRecapOffer({ streamId: "s1", position: 20 * 60, completed: true })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is null with too few slides so far, or without a recap", async () => {
    mockCdn();
    expect(await findRecapOffer({ streamId: "s1", position: 6 * 60 })).toBeNull();
    expect(await findRecapOffer({ streamId: "s1", position: 20 * 60, recap: "https://cdn.example/missing.vtt" })).toBeNull();
  });
});
