import { describe, expect, it } from "vitest";
import { recapPlaysVideo, recapVideoMoment } from "./recap-video";

describe("recapVideoMoment", () => {
  it("plays from the slide's moment for its length and a second more", () => {
    expect(recapVideoMoment({ at: 600, ownMoment: true }, 7, 3000)).toEqual({ from: 600, until: 608 });
  });

  it("stops before the viewer's position", () => {
    expect(recapVideoMoment({ at: 600, ownMoment: true }, 7, 605)).toEqual({ from: 600, until: 604 });
  });

  it("keeps the still too close to the viewer's position", () => {
    expect(recapVideoMoment({ at: 600, ownMoment: true }, 7, 602)).toBeNull();
    expect(recapVideoMoment({ at: 600, ownMoment: true }, 7, 590)).toBeNull();
  });

  it("keeps the still for a slide without its own #t", () => {
    expect(recapVideoMoment({ at: 600, ownMoment: false }, 7, 3000)).toBeNull();
  });
});

describe("recapPlaysVideo", () => {
  const base = { media: "video" as const, season: false, ads: false, reducedMotion: false };
  it("plays the film recap's moments when asked for", () => {
    expect(recapPlaysVideo(base)).toBe(true);
  });
  it("keeps stills when not asked for, for a season recap, with ads or with reduced motion", () => {
    expect(recapPlaysVideo({ ...base, media: "image" })).toBe(false);
    expect(recapPlaysVideo({ ...base, season: true })).toBe(false);
    expect(recapPlaysVideo({ ...base, ads: true })).toBe(false);
    expect(recapPlaysVideo({ ...base, reducedMotion: true })).toBe(false);
  });
});
