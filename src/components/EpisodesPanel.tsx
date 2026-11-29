import { useEffect, useMemo, useRef, useState } from "react";
import { episodeBadge, episodeDisplayTitle, episodeLabels, episodesBySeason, type EpisodeItem } from "../lib/episodes";
import { Icon } from "./controls/icons";

type Props = {
  episodes: EpisodeItem[];
  /** The episode playing: marked, and its season shown first. */
  current: EpisodeItem | null;
  seriesTitle?: string;
  language?: string | null;
  onSelect: (episode: EpisodeItem) => void;
  onClose: () => void;
};

/**
 * The Episodes panel (EYF-557): over the right of the player while the film plays on, with the series' seasons as
 * tabs and each episode's picture, number, title, length, the viewer's progress and a line of its story. The episode
 * playing is marked. Esc, the close button or a click beside it closes it.
 */
export function EpisodesPanel({ episodes, current, seriesTitle, language, onSelect, onClose }: Props) {
  const labels = episodeLabels(language);
  const seasons = useMemo(() => episodesBySeason(episodes), [episodes]);
  const [season, setSeason] = useState<number | null>(current?.season ?? seasons[0]?.season ?? null);
  const shown = seasons.find((s) => s.season === season) ?? seasons[0];
  const panelRef = useRef<HTMLDivElement | null>(null);
  const currentRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLOListElement | null>(null);

  // Focus goes to the episode playing (else the first), scrolled into view inside the list only (scrollIntoView would
  // also scroll the player).
  useEffect(() => {
    const target = currentRef.current ?? panelRef.current?.querySelector<HTMLButtonElement>(".eyz-episodes__item");
    target?.focus({ preventScroll: true });
    const list = listRef.current;
    if (target && list) {
      const top = target.offsetTop - list.offsetTop;
      if (top < list.scrollTop || top + target.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = Math.max(0, top - 8);
    }
  }, [shown?.season]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="eyz-episodes-backdrop" onClick={onClose}>
      <div
        className="eyz-episodes"
        role="dialog"
        aria-label={labels.episodes}
        ref={panelRef}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="eyz-episodes__header">
          <div className="eyz-episodes__heading">
            {seriesTitle && <span className="eyz-episodes__series">{seriesTitle}</span>}
            <span className="eyz-episodes__title">{labels.episodes}</span>
          </div>
          <button type="button" className="eyz-btn eyz-episodes__close" onClick={onClose} aria-label={labels.close}>
            <Icon name="close" />
          </button>
        </div>
        {seasons.length > 1 && (
          <div className="eyz-episodes__seasons" role="tablist">
            {seasons.map((s) => (
              <button
                key={String(s.season)}
                type="button"
                role="tab"
                aria-selected={s.season === shown?.season}
                className={`eyz-episodes__season${s.season === shown?.season ? " eyz-episodes__season--active" : ""}`}
                onClick={() => setSeason(s.season)}
              >
                {s.season != null ? labels.season(s.season) : labels.episodes}
              </button>
            ))}
          </div>
        )}
        <ol className="eyz-episodes__list" ref={listRef}>
          {(shown?.episodes ?? []).map((episode) => {
            const isCurrent = current?.catalogueId === episode.catalogueId;
            const progress =
              episode.completed ? 1 : episode.duration && episode.progressSeconds ? Math.min(1, episode.progressSeconds / episode.duration) : 0;
            const title = episodeDisplayTitle(episode, labels);
            return (
              <li key={episode.catalogueId}>
                <button
                  type="button"
                  ref={isCurrent ? currentRef : undefined}
                  className={`eyz-episodes__item${isCurrent ? " eyz-episodes__item--current" : ""}`}
                  aria-current={isCurrent ? "true" : undefined}
                  onClick={() => (isCurrent ? onClose() : onSelect(episode))}
                >
                  <span className="eyz-episodes__picture">
                    {episode.image ? <img src={episode.image} alt="" loading="lazy" /> : null}
                    {progress > 0 && (
                      <span className="eyz-episodes__progress" aria-hidden="true">
                        <span style={{ width: `${Math.round(progress * 100)}%` }} />
                      </span>
                    )}
                    {!isCurrent && (
                      <span className="eyz-episodes__play" aria-hidden="true">
                        <Icon name="play" />
                      </span>
                    )}
                  </span>
                  <span className="eyz-episodes__text">
                    <span className="eyz-episodes__meta">
                      <span className="eyz-episodes__badge">{episodeBadge(episode)}</span>
                      {episode.duration ? <span>{labels.minutes(Math.round(episode.duration / 60))}</span> : null}
                      {isCurrent && <span className="eyz-episodes__now">{labels.nowPlaying}</span>}
                    </span>
                    {title && <span className="eyz-episodes__name">{title}</span>}
                    {episode.description && <span className="eyz-episodes__description">{episode.description}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
