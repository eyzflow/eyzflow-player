import { describe, expect, it } from "vitest";
import { episodeMoment, recapAudioSwitch, recapHasEpisodeMoments, recapPlaysVideo, recapVideoMoment } from "./recap-video";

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

describe("season recaps with their episodes' moments (EYF-542)", () => {
  const base = { media: "video" as const, season: true, ads: false, reducedMotion: false };
  const E1 = "7d28c865-fe2a-4585-bd02-594738042eb8";

  it("plays a season recap only when its slides name their episodes", () => {
    expect(recapPlaysVideo({ ...base, episodeMoments: true })).toBe(true);
    expect(recapPlaysVideo({ ...base, episodeMoments: false })).toBe(false);
    expect(recapPlaysVideo({ ...base, episodeMoments: true, ads: true })).toBe(false);
    expect(recapPlaysVideo({ ...base, episodeMoments: true, media: "image" })).toBe(false);
  });

  it("finds episode moments only on slides with their own moment and a stream", () => {
    expect(recapHasEpisodeMoments([{ ownMoment: true, stream: E1 }])).toBe(true);
    expect(recapHasEpisodeMoments([{ ownMoment: false, stream: E1 }, { ownMoment: true, stream: null }])).toBe(false);
  });

  it("plays a slide's moment in its episode, not limited by the viewer's position", () => {
    expect(episodeMoment({ at: 2400, ownMoment: true, stream: E1 }, 8)).toEqual({ from: 2400, until: 2409, stream: E1 });
    expect(episodeMoment({ at: 2400, ownMoment: true, stream: null }, 8)).toBeNull();
    expect(episodeMoment({ at: 0, ownMoment: false, stream: E1 }, 8)).toBeNull();
  });
});

describe("recapAudioSwitch", () => {
  const english = { id: "en|English", language: "en", label: "English" };
  const german = { id: "de|Deutsch", language: "de", label: "Deutsch" };
  const options = [english, german];

  it("switches to the app's audio language and back to the viewer's", () => {
    expect(recapAudioSwitch(options, english, "deu")).toEqual({ to: german, back: english });
    expect(recapAudioSwitch(options, english, "de-DE")).toEqual({ to: german, back: english });
  });

  it("does nothing when it already plays, the stream lacks it, or no language is set", () => {
    expect(recapAudioSwitch(options, german, "de")).toBeNull();
    expect(recapAudioSwitch(options, english, "ja")).toBeNull();
    expect(recapAudioSwitch(options, english, undefined)).toBeNull();
    expect(recapAudioSwitch(options, null, "de")).toBeNull();
  });
});
