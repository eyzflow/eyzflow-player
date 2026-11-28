import { useCallback, useMemo, useRef, useState } from "react";
import { recapVideoMoment } from "../lib/recap-video";
import { RECAP_VIDEO_MAX_HEIGHT, segmentKey, warmSegments, type SegmentRequest } from "../lib/recap-preload";
import type { RecapSlide } from "../lib/recap";

/** Where the front photo of the recap stands in the player, in pixels: the video takes its place. */
export type RecapVideoFrame = { left: number; top: number; width: number; height: number; dir: 1 | -1 };

/** What the slideshow drives: one slide's moment on the front photo at a time. */
export type RecapVideoControl = {
  /**
   * Plays the slide's moment on `card` (the front photo's element) once its landing is done and a frame of it is on
   * screen; until then the still shows. Once it shows, the start of `next`'s moment is preloaded. Returns the function
   * that stops it. A slide without a playable moment keeps its still.
   */
  show: (card: HTMLElement, slide: RecapSlide, slideSeconds: number, dir: 1 | -1, next?: { slide: RecapSlide; seconds: number }) => () => void;
  /** The slideshow paused, or finished: the moment holds still with it. */
  setPaused: (paused: boolean) => void;
};

/** The front photo's landing (`eyz-recap-land`): the video fades in only after it, onto the photo at rest. */
const LAND_MS = 850;
/** Closing waits at most this long for the film to be back where the viewer was, before it plays on anyway. */
const RETURN_TIMEOUT_MS = 4000;

/** The landed photo's tilt, then its slow drift (`eyz-recap-float`), in the direction the slideshow travels. */
function floatKeyframes(dir: 1 | -1): Keyframe[] {
  const rest = `translate(${dir}%, -1%) rotate(${2 * dir}deg)`;
  return [{ transform: rest }, { transform: `${rest} translate(-2.6%, 2.5%) rotate(-2.5deg)` }];
}

/**
 * The recap's moments of the film, played on the film's own <video> from the main stream: the element stays where it
 * is in the player and is laid over the front photo (`eyz-player--recap-video`), muted, while `hold` keeps playback
 * reporting quiet. `begin` before the first slide, `end` to put the film back where the viewer was.
 */
export function useRecapVideo(options: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  hold: (on: boolean) => void;
  capHeight: (maxHeight: number | null) => void;
  segmentsAt: (time: number) => Promise<SegmentRequest[]>;
}) {
  const { videoRef, hold, capHeight, segmentsAt } = options;
  // Segments already preloaded in this recap, and the preloads still running (stopped on close).
  const warmed = useRef(new Set<string>());
  const preloads = useRef<AbortController | null>(null);
  const [frame, setFrame] = useState<RecapVideoFrame | null>(null);
  const [showing, setShowing] = useState(false);
  const saved = useRef<{ position: number; muted: boolean } | null>(null);
  const paused = useRef(false);
  // The moment being shown, so a pause or play reaches it.
  const current = useRef<{ until: number; animation: Animation | null } | null>(null);

  const begin = useCallback(
    (position: number) => {
      const video = videoRef.current;
      if (!video || saved.current) return;
      saved.current = { position, muted: video.muted };
      paused.current = false;
      hold(true);
      capHeight(RECAP_VIDEO_MAX_HEIGHT);
      video.muted = true;
      warmed.current.clear();
      preloads.current = new AbortController();
    },
    [videoRef, hold, capHeight],
  );

  /** Fetches the first seconds of `from` into the HTTP cache, so the seek there is answered from it. */
  const preload = useCallback(
    async (from: number) => {
      const signal = preloads.current?.signal;
      if (!signal || signal.aborted) return;
      const requests = (await segmentsAt(from)).filter((r) => !warmed.current.has(segmentKey(r)));
      for (const r of requests) warmed.current.add(segmentKey(r));
      if (requests.length && !signal.aborted) await warmSegments(requests, signal);
    },
    [segmentsAt],
  );

  const show = useCallback(
    (card: HTMLElement, slide: RecapSlide, slideSeconds: number, dir: 1 | -1, next?: { slide: RecapSlide; seconds: number }) => {
      const video = videoRef.current;
      const position = saved.current?.position;
      setShowing(false);
      const moment = video && position !== undefined ? recapVideoMoment(slide, slideSeconds, position) : null;
      const nextMoment = next && position !== undefined ? recapVideoMoment(next.slide, next.seconds, position) : null;
      // Preloaded once this moment is on screen, so it doesn't take bandwidth from this seek.
      const preloadNext = () => {
        if (nextMoment) void preload(nextMoment.from);
      };
      if (!video || !moment) {
        setFrame(null);
        preloadNext();
        return () => {};
      }

      const measure = () =>
        setFrame({ left: card.offsetLeft, top: card.offsetTop, width: card.offsetWidth, height: card.offsetHeight, dir });
      measure();
      const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
      resize?.observe(card);

      // Started with the slide, so the video drifts in step with the photo under it.
      const animation =
        typeof video.animate === "function"
          ? video.animate(floatKeyframes(dir), { delay: LAND_MS, duration: (slideSeconds + 1) * 1000, easing: "ease-in-out", fill: "both" })
          : null;
      if (paused.current) animation?.pause();
      current.current = { until: moment.until, animation };

      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const landed = performance.now() + LAND_MS;
      const reveal = () => {
        if (stopped) return;
        preloadNext();
        const wait = landed - performance.now();
        if (wait > 0) timer = setTimeout(() => !stopped && setShowing(true), wait);
        else setShowing(true);
      };
      const onSeeked = () => {
        if (stopped) return;
        if (!paused.current) void video.play().catch(() => {});
        // Revealed on a frame actually painted at the new moment, not on the seek's end, which can come before it.
        const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
        if (typeof v.requestVideoFrameCallback === "function") v.requestVideoFrameCallback(reveal);
        else video.addEventListener("playing", reveal, { once: true });
      };
      const onTimeUpdate = () => {
        if (!stopped && video.currentTime >= moment.until && !video.paused) video.pause();
      };
      video.addEventListener("seeked", onSeeked, { once: true });
      video.addEventListener("timeupdate", onTimeUpdate);
      video.currentTime = moment.from;

      return () => {
        stopped = true;
        if (timer) clearTimeout(timer);
        resize?.disconnect();
        animation?.cancel();
        video.removeEventListener("seeked", onSeeked);
        video.removeEventListener("playing", reveal);
        video.removeEventListener("timeupdate", onTimeUpdate);
        video.pause();
        if (current.current?.animation === animation) current.current = null;
        setShowing(false);
      };
    },
    [videoRef, preload],
  );

  const setPaused = useCallback(
    (next: boolean) => {
      paused.current = next;
      const video = videoRef.current;
      const moment = current.current;
      if (!video || !moment) return;
      if (next) {
        video.pause();
        moment.animation?.pause();
      } else {
        moment.animation?.play();
        if (video.currentTime < moment.until && !video.seeking) void video.play().catch(() => {});
      }
    },
    [videoRef],
  );

  /**
   * Puts the film back where the viewer was, with its sound, and lets playback report again; then it may play.
   * `restore: false` only gives the sound back and lets it report (another stream took the video's place).
   */
  const end = useCallback(async (options: { restore?: boolean } = {}) => {
    const video = videoRef.current;
    const back = saved.current;
    saved.current = null;
    current.current = null;
    preloads.current?.abort();
    preloads.current = null;
    setFrame(null);
    setShowing(false);
    if (!video || !back) return;
    capHeight(null);
    video.muted = back.muted;
    if (options.restore === false) {
      hold(false);
      return;
    }
    video.pause();
    if (Math.abs(video.currentTime - back.position) > 0.05) {
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          video.removeEventListener("seeked", done);
          resolve();
        };
        const timer = setTimeout(done, RETURN_TIMEOUT_MS);
        video.addEventListener("seeked", done);
        video.currentTime = back.position;
      });
    }
    hold(false);
  }, [videoRef, hold, capHeight]);

  const control = useMemo<RecapVideoControl>(() => ({ show, setPaused }), [show, setPaused]);
  return { frame, showing, begin, end, control };
}
