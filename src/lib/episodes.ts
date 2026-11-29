import { API_ORIGIN } from "./api";
import { matchesLanguage } from "./playback-preferences";

/**
 * Episodes of a series (EYF-557): the Next episode button, the Episodes panel and the end screen's "Up next". The
 * player finds them itself from the episode it plays (`catalogueId`) on the storefront (`storefrontId`), or the app
 * passes its own list (`episodes`).
 */

/** One episode the player can switch to. */
export type EpisodeItem = {
  /** The episode's catalogue entry (watch progress is saved to it). */
  catalogueId: string;
  /** The stream it plays (its offer's full film). */
  streamId: string;
  /** The offer, for licensor royalties. */
  offerId?: string;
  season: number | null;
  episode: number | null;
  title: string;
  description?: string;
  /** A picture of the episode. */
  image?: string;
  /** Length in seconds. */
  duration?: number;
  /** Where the viewer stopped, in seconds; null or absent when not started. */
  progressSeconds?: number | null;
  /** The viewer watched it to the end. */
  completed?: boolean;
  /** Its season recaps ("Previously"), one per language: offered at the start of the episode. */
  seasonRecaps?: { language: string; url: string }[];
  /** Anything of the app's own, handed back with `onEpisodeChange`. */
  data?: unknown;
};

/** What `onEpisodeChange` gets with the episode: `preventDefault()` leaves the switch to the app. */
export type EpisodeChangeContext = {
  /** "next" (button, Shift+N), "previous" (Shift+P), "panel" (the Episodes panel) or "upNext" (the end screen). */
  source: "next" | "previous" | "panel" | "upNext";
  preventDefault: () => void;
};

/** The episodes in viewing order: season, then episode; unnumbered ones last, in their order. */
export function sortEpisodes(list: EpisodeItem[]): EpisodeItem[] {
  const rank = (n: number | null) => (n == null ? Number.POSITIVE_INFINITY : n);
  return list
    .map((episode, index) => ({ episode, index }))
    .sort((a, b) => rank(a.episode.season) - rank(b.episode.season) || rank(a.episode.episode) - rank(b.episode.episode) || a.index - b.index)
    .map(({ episode }) => episode);
}

/** The episode playing (by catalogue entry, else by stream) and the ones before and after it in viewing order. */
export function episodeNeighbours(
  list: EpisodeItem[],
  current: { catalogueId?: string | null; streamId: string },
): { current: EpisodeItem | null; previous: EpisodeItem | null; next: EpisodeItem | null } {
  const ordered = sortEpisodes(list);
  let index = current.catalogueId ? ordered.findIndex((e) => e.catalogueId === current.catalogueId) : -1;
  if (index < 0) index = ordered.findIndex((e) => e.streamId === current.streamId);
  if (index < 0) return { current: null, previous: null, next: null };
  return { current: ordered[index], previous: ordered[index - 1] ?? null, next: ordered[index + 1] ?? null };
}

/** The episodes grouped by season, in order; one group without a number when none has one. */
export function episodesBySeason(list: EpisodeItem[]): { season: number | null; episodes: EpisodeItem[] }[] {
  const groups: { season: number | null; episodes: EpisodeItem[] }[] = [];
  for (const episode of sortEpisodes(list)) {
    const last = groups[groups.length - 1];
    if (last && last.season === episode.season) last.episodes.push(episode);
    else groups.push({ season: episode.season, episodes: [episode] });
  }
  return groups;
}

/** "S1 E3", "E3" without a season, "" without either. */
export function episodeBadge(episode: Pick<EpisodeItem, "season" | "episode">): string {
  const parts = [episode.season != null ? `S${episode.season}` : "", episode.episode != null ? `E${episode.episode}` : ""];
  return parts.filter(Boolean).join(" ");
}

/** Where to start an episode: the viewer's position, unless it is finished or barely started. */
export function episodeStartTime(episode: Pick<EpisodeItem, "progressSeconds" | "completed" | "duration">): number | undefined {
  const at = episode.progressSeconds ?? 0;
  if (episode.completed || at < 10) return undefined;
  if (episode.duration && at >= episode.duration - 30) return undefined;
  return at;
}

/** The season recap in the first wanted language the episode has, else none. */
export function episodeSeasonRecap(episode: Pick<EpisodeItem, "seasonRecaps">, wanted: (string | null | undefined)[]): string | undefined {
  const recaps = episode.seasonRecaps ?? [];
  for (const language of wanted) {
    const match = recaps.find((r) => matchesLanguage(r.language, language));
    if (match) return match.url;
  }
  return recaps[0]?.url;
}

/**
 * An episode's title for the player: its localized title, else its own, without the series title in front and the
 * "S01E03" code behind ("Ballroom - S01E03" → ""); empty when nothing but those is left (the badge says enough).
 */
export function cleanEpisodeTitle(raw: string, seriesTitle?: string | null): string {
  let title = raw.trim();
  if (seriesTitle && title.toLowerCase().startsWith(seriesTitle.trim().toLowerCase())) title = title.slice(seriesTitle.trim().length);
  title = title.replace(/\s*[-–—:|]?\s*S\d{1,3}\s*E\d{1,4}\s*$/i, "").replace(/^\s*[-–—:|]\s*/, "").trim();
  return title;
}

type ApiArtwork = { thumb_url?: string | null; url?: string | null; type?: string | number | null };
type ApiLocalization = { language_code?: string; title?: string | null; overview?: string | null; pitch?: string | null };
type ApiOffer = {
  id?: string;
  availability?: string | null;
  full_film?: { id?: string; season_recaps?: { language?: string; url?: string }[] } | null;
};
export type ApiEpisode = {
  id?: string;
  title?: string;
  season_number?: number | null;
  episode_number?: number | null;
  runtime?: number | null;
  localizations?: ApiLocalization[];
  artworks?: ApiArtwork[];
  offers?: ApiOffer[];
  availability?: string | null;
  watch_progress?: { progress_seconds?: number | null; completed?: boolean } | null;
};

/** One content API episode (`catalogues/:series/hierarchy`) as an EpisodeItem; null without a playable full film. */
export function episodeFromApi(item: ApiEpisode, options: { language?: string | null; seriesTitle?: string | null } = {}): EpisodeItem | null {
  const offer = (item.offers ?? []).find((o) => o.full_film?.id && o.availability !== "licence_ended") ?? (item.offers ?? []).find((o) => o.full_film?.id);
  const streamId = offer?.full_film?.id;
  if (!item.id || !streamId) return null;
  const localization =
    (item.localizations ?? []).find((l) => options.language && matchesLanguage(l.language_code ?? null, options.language)) ?? item.localizations?.[0];
  const title = cleanEpisodeTitle(localization?.title?.trim() || item.title || "", options.seriesTitle);
  const description = (localization?.pitch || localization?.overview || "").trim();
  const artwork = (item.artworks ?? []).find((a) => a.thumb_url || a.url);
  const seasonRecaps = (offer?.full_film?.season_recaps ?? [])
    .filter((r): r is { language: string; url: string } => !!r.language && !!r.url)
    .map(({ language, url }) => ({ language, url }));
  return {
    catalogueId: item.id,
    streamId,
    ...(offer?.id ? { offerId: offer.id } : {}),
    season: item.season_number ?? null,
    episode: item.episode_number ?? null,
    title,
    ...(description ? { description } : {}),
    ...(artwork ? { image: artwork.thumb_url || artwork.url || undefined } : {}),
    ...(item.runtime ? { duration: item.runtime * 60 } : {}),
    progressSeconds: item.watch_progress?.progress_seconds ?? null,
    completed: item.watch_progress?.completed ?? false,
    ...(seasonRecaps.length ? { seasonRecaps } : {}),
  };
}

/** The pages of a series' episodes fetched at most (100 each). */
const MAX_PAGES = 5;

/**
 * The series of the episode `catalogueId` and all its episodes, from the content API of `storefrontId`; null when it
 * is not an episode or cannot be read. With `authorization` (the viewer's token) the episodes carry the viewer's watch
 * progress; a token the storefront does not know is dropped and the list read without it.
 */
export async function loadSeriesEpisodes(options: {
  storefrontId: string;
  catalogueId: string;
  authorization?: string;
  language?: string | null;
  signal?: AbortSignal;
  apiOrigin?: string;
}): Promise<{ seriesTitle: string; episodes: EpisodeItem[] } | null> {
  const base = `${options.apiOrigin ?? API_ORIGIN}/v1/content/storefront/${encodeURIComponent(options.storefrontId)}`;
  const lang = options.language ? `lang=${encodeURIComponent(options.language)}` : "";
  let authorization = options.authorization;
  const get = async <T,>(path: string): Promise<T | null> => {
    const request = (auth?: string) =>
      fetch(`${base}${path}`, { signal: options.signal, credentials: "omit", headers: auth ? { Authorization: auth } : {} });
    let res = await request(authorization);
    if (res.status === 401 && authorization) {
      authorization = undefined;
      res = await request();
    }
    return res.ok ? ((await res.json()) as T) : null;
  };
  try {
    const detail = await get<{ content_type?: number; series_context?: { series?: { id?: string; title?: string; localizations?: ApiLocalization[] } | null } | null }>(
      `/catalogues/${encodeURIComponent(options.catalogueId)}${lang ? `?${lang}` : ""}`,
    );
    const series = detail?.series_context?.series;
    if (!detail || detail.content_type !== 3 || !series?.id) return null;
    const seriesTitle =
      (series.localizations ?? []).find((l) => options.language && matchesLanguage(l.language_code ?? null, options.language))?.title?.trim() ||
      series.title ||
      "";
    const items: ApiEpisode[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const query = [`content_type=3`, `limit=100`, `page=${page}`, lang].filter(Boolean).join("&");
      const res = await get<{ items?: ApiEpisode[]; total?: number }>(`/catalogues/${encodeURIComponent(series.id)}/hierarchy?${query}`);
      if (!res?.items) break;
      items.push(...res.items);
      if (!res.items.length || items.length >= (res.total ?? 0)) break;
    }
    const rawSeriesTitle = series.title ?? seriesTitle;
    const episodes = items
      .map((item) => episodeFromApi(item, { language: options.language, seriesTitle: rawSeriesTitle }))
      .filter((e): e is EpisodeItem => !!e);
    return episodes.length ? { seriesTitle, episodes: sortEpisodes(episodes) } : null;
  } catch {
    return null;
  }
}

type Labels = {
  nextEpisode: string;
  episodes: string;
  season: (n: number) => string;
  episode: (n: number) => string;
  nowPlaying: string;
  minutes: (n: number) => string;
  close: string;
};

const LABELS: Record<string, Labels> = {
  en: {
    nextEpisode: "Next episode",
    episodes: "Episodes",
    season: (n) => `Season ${n}`,
    episode: (n) => `Episode ${n}`,
    nowPlaying: "Now playing",
    minutes: (n) => `${n} min`,
    close: "Close",
  },
  de: {
    nextEpisode: "Nächste Folge",
    episodes: "Folgen",
    season: (n) => `Staffel ${n}`,
    episode: (n) => `Folge ${n}`,
    nowPlaying: "Läuft gerade",
    minutes: (n) => `${n} Min.`,
    close: "Schließen",
  },
  fr: {
    nextEpisode: "Épisode suivant",
    episodes: "Épisodes",
    season: (n) => `Saison ${n}`,
    episode: (n) => `Épisode ${n}`,
    nowPlaying: "En cours",
    minutes: (n) => `${n} min`,
    close: "Fermer",
  },
  nl: {
    nextEpisode: "Volgende aflevering",
    episodes: "Afleveringen",
    season: (n) => `Seizoen ${n}`,
    episode: (n) => `Aflevering ${n}`,
    nowPlaying: "Speelt nu",
    minutes: (n) => `${n} min`,
    close: "Sluiten",
  },
};

/** The episode controls' texts in the viewer's language (en, de, fr, nl; English otherwise). */
export function episodeLabels(language?: string | null): Labels {
  const lang = (language || (typeof navigator !== "undefined" ? navigator.language : "en")).toLowerCase().split("-")[0];
  return LABELS[lang] ?? LABELS.en;
}

/** The title to show for an episode: its own, else "Episode 3". */
export function episodeDisplayTitle(episode: Pick<EpisodeItem, "title" | "episode">, labels: Labels): string {
  return episode.title || (episode.episode != null ? labels.episode(episode.episode) : "");
}
