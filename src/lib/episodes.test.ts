import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanEpisodeTitle,
  episodeBadge,
  episodeFromApi,
  episodeNeighbours,
  episodeSeasonRecap,
  episodeStartTime,
  episodesBySeason,
  loadSeriesEpisodes,
  sortEpisodes,
  type EpisodeItem,
} from "./episodes";

const ep = (season: number | null, episode: number | null, extra: Partial<EpisodeItem> = {}): EpisodeItem => ({
  catalogueId: `c-${season}-${episode}`,
  streamId: `s-${season}-${episode}`,
  season,
  episode,
  title: "",
  ...extra,
});

describe("episode order and neighbours", () => {
  const list = [ep(2, 1), ep(1, 2), ep(1, 1), ep(null, null, { catalogueId: "extra" }), ep(1, 3)];

  it("sorts by season, then episode, unnumbered last", () => {
    expect(sortEpisodes(list).map((e) => e.catalogueId)).toEqual(["c-1-1", "c-1-2", "c-1-3", "c-2-1", "extra"]);
  });

  it("finds the previous and next episode across seasons, by catalogue entry or else by stream", () => {
    expect(episodeNeighbours(list, { catalogueId: "c-1-3", streamId: "x" })).toMatchObject({
      previous: { catalogueId: "c-1-2" },
      next: { catalogueId: "c-2-1" },
    });
    const first = episodeNeighbours(list, { streamId: "s-1-1" });
    expect(first.previous).toBeNull();
    expect(first.next?.catalogueId).toBe("c-1-2");
    expect(episodeNeighbours(list, { catalogueId: "film", streamId: "film" })).toEqual({ current: null, previous: null, next: null });
  });

  it("groups by season", () => {
    expect(episodesBySeason(list).map((g) => [g.season, g.episodes.length])).toEqual([[1, 3], [2, 1], [null, 1]]);
  });

  it("names episodes S1 E3", () => {
    expect(episodeBadge({ season: 1, episode: 3 })).toBe("S1 E3");
    expect(episodeBadge({ season: null, episode: 3 })).toBe("E3");
    expect(episodeBadge({ season: null, episode: null })).toBe("");
  });
});

describe("starting and recaps", () => {
  it("starts where the viewer stopped, unless finished, barely started or at the very end", () => {
    expect(episodeStartTime({ progressSeconds: 600, duration: 1700 })).toBe(600);
    expect(episodeStartTime({ progressSeconds: 600, completed: true })).toBeUndefined();
    expect(episodeStartTime({ progressSeconds: 5 })).toBeUndefined();
    expect(episodeStartTime({ progressSeconds: 1690, duration: 1700 })).toBeUndefined();
    expect(episodeStartTime({ progressSeconds: null })).toBeUndefined();
  });

  it("picks the season recap in the wanted language, else the first", () => {
    const recaps = { seasonRecaps: [{ language: "de", url: "de.vtt" }, { language: "en", url: "en.vtt" }] };
    expect(episodeSeasonRecap(recaps, [undefined, "en-GB"])).toBe("en.vtt");
    expect(episodeSeasonRecap(recaps, ["fr"])).toBe("de.vtt");
    expect(episodeSeasonRecap({}, ["de"])).toBeUndefined();
  });
});

describe("episodes from the content API", () => {
  it("cleans the series title and the S01E03 code out of a title", () => {
    expect(cleanEpisodeTitle("Ballroom, danser pour exister - S01E03", "Ballroom, danser pour exister")).toBe("");
    expect(cleanEpisodeTitle("Ballroom - S01E03 ", null)).toBe("Ballroom");
    expect(cleanEpisodeTitle("Die Probe", "Ballroom")).toBe("Die Probe");
    expect(cleanEpisodeTitle("Show: The Pilot", "Show")).toBe("The Pilot");
  });

  it("maps a hierarchy item: full film stream, localized text, picture, minutes, progress, season recaps", () => {
    const item = {
      id: "cat-3",
      title: "Ballroom - S01E03",
      season_number: 1,
      episode_number: 3,
      runtime: 28,
      localizations: [
        { language_code: "en", title: "", pitch: "English pitch" },
        { language_code: "de", title: "", overview: "", pitch: "Familie und Geschäft" },
      ],
      artworks: [{ thumb_url: "https://static.example/t.webp" }],
      offers: [{ id: "offer-3", availability: "available", full_film: { id: "stream-3", season_recaps: [{ language: "de", url: "https://cdn/p.vtt" }] } }],
      watch_progress: { progress_seconds: 300, completed: false },
    };
    expect(episodeFromApi(item, { language: "de", seriesTitle: "Ballroom" })).toEqual({
      catalogueId: "cat-3",
      streamId: "stream-3",
      offerId: "offer-3",
      season: 1,
      episode: 3,
      title: "",
      description: "Familie und Geschäft",
      image: "https://static.example/t.webp",
      duration: 1680,
      progressSeconds: 300,
      completed: false,
      seasonRecaps: [{ language: "de", url: "https://cdn/p.vtt" }],
    });
  });

  it("skips an episode without a full film", () => {
    expect(episodeFromApi({ id: "x", offers: [{ id: "o", full_film: null }] })).toBeNull();
  });
});

describe("loadSeriesEpisodes", () => {
  afterEach(() => vi.unstubAllGlobals());

  const response = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });

  it("reads the series from the episode, then its episodes, and retries without an unknown token", async () => {
    const calls: { url: string; auth?: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
        calls.push({ url, auth: init.headers.Authorization });
        if (init.headers.Authorization) return response({}, 401);
        if (url.includes("/hierarchy")) {
          return response({
            total: 2,
            items: [
              { id: "e2", title: "Show - S01E02", season_number: 1, episode_number: 2, offers: [{ id: "o2", full_film: { id: "s2" } }] },
              { id: "e1", title: "Show - S01E01", season_number: 1, episode_number: 1, offers: [{ id: "o1", full_film: { id: "s1" } }] },
            ],
          });
        }
        return response({ content_type: 3, series_context: { series: { id: "series-1", title: "Show", localizations: [] } } });
      }),
    );
    const found = await loadSeriesEpisodes({ storefrontId: "sf", catalogueId: "e2", authorization: "token", language: "de", apiOrigin: "https://api.test" });
    expect(found?.seriesTitle).toBe("Show");
    expect(found?.episodes.map((e) => e.catalogueId)).toEqual(["e1", "e2"]);
    expect(calls[0]).toEqual({ url: "https://api.test/v1/content/storefront/sf/catalogues/e2?lang=de", auth: "token" });
    expect(calls.slice(1).every((c) => !c.auth)).toBe(true);
    expect(calls.some((c) => c.url === "https://api.test/v1/content/storefront/sf/catalogues/series-1/hierarchy?content_type=3&limit=100&page=1&lang=de")).toBe(true);
  });

  it("is null for a film", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ content_type: 0, series_context: null })));
    expect(await loadSeriesEpisodes({ storefrontId: "sf", catalogueId: "film" })).toBeNull();
  });
});
