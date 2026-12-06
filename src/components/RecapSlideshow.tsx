import { useEffect, useReducer, useRef, useState } from "react";
import { recapLabels, type Recap } from "../lib/recap";
import { slideStep } from "../lib/recap-slide-step";
import { Icon } from "./controls/icons";
import type { RecapVideoControl } from "./use-recap-video";

type Props = {
  recap: Recap;
  /** The slides to show (those up to the film position), in order. */
  slides: Recap["slides"];
  /** Back to the film; the player resumes playback. */
  onClose: () => void;
  /** The film's own moments on the front photo instead of its still (`recapVideo`); without it, stills only. */
  video?: RecapVideoControl;
};

/** Seconds a slide shows when its cue has no usable length. */
const FALLBACK_SECONDS = 7;

/**
 * The recap: one slide at a time over the video, the image beside its title and text. It moves on by itself on the
 * recap's own clock (each cue's length); ← / → step, Space pauses, Esc closes. Every part has an `eyz-recap…` class.
 */
export function RecapSlideshow({ recap, slides, onClose, video }: Props) {
  // Its buttons in the recap's own language, so a German recap never says "Next".
  const labels = recapLabels(recap.language ?? undefined);
  const count = slides.length;
  // `done`: finished, the last slide stays with "Continue watching". `run` changes on every step, so a slide shown
  // again starts its clock (and progress) over.
  const [{ index, done, run, dir, trail }, dispatch] = useReducer(slideStep, { index: 0, done: false, run: 0, dir: 1, trail: [] });
  const [paused, setPaused] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const frontRef = useRef<HTMLDivElement | null>(null);
  const slide = slides[index];
  const last = index === count - 1;
  const seconds = slide && slide.end > slide.start ? slide.end - slide.start : FALLBACK_SECONDS;
  const go = (to: number) => dispatch({ type: "go", to, count });
  const forward = () => dispatch(last ? { type: "finish" } : { type: "go", to: index + 1, count });

  // Auto-advance on the slide's own length. A pause keeps what is left of it, as the progress bar does.
  const remaining = useRef(seconds * 1000);
  useEffect(() => {
    remaining.current = seconds * 1000;
  }, [index, run, seconds]);
  useEffect(() => {
    if (paused || done) return;
    const started = Date.now();
    const timer = setTimeout(
      () => dispatch(last ? { type: "finish" } : { type: "go", to: index + 1, count }),
      Math.max(0, remaining.current),
    );
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - started;
    };
  }, [index, run, paused, done, last, count]);

  // Each slide's moment of the film plays on its photo, from the moment the photo lands; a step stops it. Its functions
  // are stable; the control itself changes with the sound, which must not start the moment over.
  const showMoment = video?.show;
  const pauseMoment = video?.setPaused;
  useEffect(() => {
    const card = frontRef.current;
    if (!showMoment || !card || !slide) return;
    const following = slides[index + 1];
    const next = following ? { slide: following, seconds: following.end > following.start ? following.end - following.start : FALLBACK_SECONDS } : undefined;
    return showMoment(card, slide, seconds, dir, next);
    // Per step only: a pause or a resize doesn't start the moment over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMoment, run]);
  useEffect(() => {
    pauseMoment?.(paused || done);
  }, [pauseMoment, paused, done]);

  // The next image loads while this slide shows.
  useEffect(() => {
    const next = slides[index + 1];
    if (next) new Image().src = next.imageUrl;
  }, [index, slides]);

  // Focus moves into the slideshow on open.
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const onButton = (e.target as HTMLElement | null)?.tagName === "BUTTON";
      switch (e.key) {
        case "Escape":
          onClose();
          break;
        case "m":
          if (!video) return;
          video.setSound(!video.sound);
          break;
        case "ArrowLeft":
          dispatch({ type: "go", to: index - 1, count });
          break;
        case "ArrowRight":
          dispatch(last ? { type: "finish" } : { type: "go", to: index + 1, count });
          break;
        case " ":
        case "k":
          if (onButton && e.key === " ") return;
          if (done) {
            dispatch({ type: "go", to: 0, count });
            setPaused(false);
          } else setPaused((p) => !p);
          break;
        default:
          return;
      }
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, last, done, count, onClose, video]);

  if (!slide) return null;

  return (
    <div
      ref={rootRef}
      className={`eyz-recap${video ? " eyz-recap--video" : ""}`}
      role="dialog"
      aria-label={recap.title ? `${labels.recap}: ${recap.title}` : labels.recap}
      tabIndex={-1}
    >
      <div className="eyz-recap__progress" aria-hidden="true">
        {slides.map((s, i) => (
          <span key={`${s.start}-${i}`} className="eyz-recap__segment">
            <span
              key={i === index ? `on-${index}-${run}` : "off"}
              className={`eyz-recap__segment-fill${i < index || (i === index && done) ? " eyz-recap__segment-fill--full" : ""}${i === index && !done ? " eyz-recap__segment-fill--running" : ""}`}
              style={
                i === index && !done
                  ? ({ "--eyz-recap-seconds": `${seconds}s`, animationPlayState: paused ? "paused" : "running" } as React.CSSProperties)
                  : undefined
              }
            />
          </span>
        ))}
      </div>

      <header className="eyz-recap__header">
        <div className="eyz-recap__heading">
          <span className="eyz-recap__eyebrow">{labels.recap}</span>
          {recap.title && <span className="eyz-recap__title">{recap.title}</span>}
        </div>
        <div className="eyz-recap__actions eyz-glass">
        {video && (
          <button
            type="button"
            className="eyz-recap__icon-btn eyz-recap__sound"
            onClick={() => video.setSound(!video.sound)}
            aria-pressed={video.sound}
            aria-label={video.sound ? labels.soundOff : labels.soundOn}
            title={video.sound ? labels.soundOff : labels.soundOn}
          >
            <Icon name={video.sound ? "volumeUp" : "volumeOff"} size={20} />
          </button>
        )}
        <button type="button" className="eyz-recap__icon-btn eyz-recap__close" onClick={onClose} aria-label={labels.close} title={labels.close}>
          <Icon name="close" size={22} />
        </button>
        </div>
      </header>

      <div
        className={`eyz-recap__stage eyz-recap__stage--${dir > 0 ? "next" : "prev"}`}
        style={{ "--eyz-recap-play": paused ? "paused" : "running", "--dir": dir } as React.CSSProperties}
      >
        {/* The picture itself, blurred, as a glow behind everything; the new one fades in over the one before. */}
        {trail[0] && slides[trail[0].index] && (
          <img key={`glow-${trail[0].run}`} className="eyz-recap__glow" src={slides[trail[0].index].imageUrl} alt="" aria-hidden="true" />
        )}
        <img key={`glow-${run}`} className="eyz-recap__glow eyz-recap__glow--new" src={slide.imageUrl} alt="" aria-hidden="true" />

        {/* Keyed by step: a photo keeps its element as it moves back in the stack, so it moves there smoothly. */}
        <div className="eyz-recap__stack">
          {[...trail].reverse().map((shown) =>
            slides[shown.index] ? (
              <PhotoCard
                key={`card-${shown.run}`}
                slide={slides[shown.index]}
                place={trail.indexOf(shown) === 0 ? "behind" : trail.indexOf(shown) === 1 ? "further" : "gone"}
              />
            ) : null,
          )}
          <PhotoCard key={`card-${run}`} slide={slide} place="front" cardRef={frontRef} />
        </div>

        <div key={`copy-${run}`} className="eyz-recap__copy" aria-live="polite" aria-atomic="true">
          {slide.title && <h2 className="eyz-recap__slide-title">{slide.title}</h2>}
          {slide.body && <p className="eyz-recap__body">{slide.body}</p>}
        </div>
      </div>

      <footer className="eyz-recap__nav">
        <div className="eyz-recap__transport eyz-glass">
        <button
          type="button"
          className="eyz-recap__icon-btn"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          aria-label={labels.previous}
          title={labels.previous}
        >
          <Icon name="chevronLeft" />
        </button>
        <button
          type="button"
          className="eyz-recap__icon-btn eyz-recap__play"
          onClick={() => {
            if (done) {
              go(0);
              setPaused(false);
            } else setPaused((p) => !p);
          }}
          aria-label={done ? labels.play : paused ? labels.play : labels.pause}
          title={done ? labels.play : paused ? labels.play : labels.pause}
        >
          <Icon name={paused || done ? "play" : "pause"} />
        </button>
        <button
          type="button"
          className="eyz-recap__icon-btn"
          onClick={forward}
          disabled={last && done}
          aria-label={labels.next}
          title={labels.next}
        >
          <Icon name="chevronRight" />
        </button>
        </div>
        <button type="button" className={`eyz-recap__continue eyz-glass${done ? " eyz-recap__continue--done" : ""}`} onClick={onClose} aria-label={labels.continueWatching}>
          <Icon name="play" size={20} />
          <span>{labels.continueWatching}</span>
        </button>
      </footer>
    </div>
  );
}

type CardProps = {
  slide: Recap["slides"][number];
  /** Where it is in the stack: on top, just behind it, further back, or fading out. */
  place: "front" | "behind" | "further" | "gone";
  /** The front photo's element, where the slide's moment of the film plays. */
  cardRef?: React.Ref<HTMLDivElement>;
};

/**
 * One photo of the stack. It lands from the side the slideshow travels, tilted, then floats gently for as long as its
 * slide lasts. When the next one lands on it, it moves back in the stack (tilted the other way, darker), then further
 * back, then fades out. The landing and the float are on inner elements, so moving back never interrupts them.
 */
function PhotoCard({ slide, place, cardRef }: CardProps) {
  const seconds = slide.end > slide.start ? slide.end - slide.start : FALLBACK_SECONDS;
  return (
    <div ref={cardRef} className={`eyz-recap__card eyz-recap__card--${place}`} aria-hidden="true" style={{ "--card-seconds": `${seconds}s` } as React.CSSProperties}>
      <div className="eyz-recap__card-land">
        <div className="eyz-recap__card-float">
          <img className="eyz-recap__image" src={slide.imageUrl} alt="" draggable={false} />
        </div>
      </div>
    </div>
  );
}
