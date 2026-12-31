import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadShaka } from "../lib/shaka-loader";
import { configureDrm, drmServers } from "../lib/drm";
import { manifestFormatFor, probeKeySystems, streamManifestUrl } from "../lib/manifest";
import { episodeMoment } from "../lib/recap-video";
import { RECAP_VIDEO_MAX_HEIGHT } from "../lib/recap-preload";
import { startupAbr } from "../lib/playback-preferences";
import type { RecapSlide } from "../lib/recap";
import type { ShakaPlayerApi } from "../lib/shaka-types";
import {
  FADE_IN_MS,
  FADE_OUT_SECONDS,
  floatKeyframes,
  LAND_MS,
  readSound,
  RECAP_SOUND_VOLUME,
  writeSound,
  type RecapVideoControl,
  type RecapVideoFrame,
} from "./use-recap-video";

/** A moment that shows no frame within this long keeps its still (no rights to that episode, slow network). */
const START_TIMEOUT_MS = 5000;

/**
 * A season recap's moments (EYF-542): each slide plays its moment of the earlier episode it names (`&s=`), on a second,
 * muted <video> laid over the front photo, from that episode's own stream. It is a bare Shaka player: no playback
 * session, analytics, watch progress or royalties, at most 720p. The licence is asked with the viewer's own
 * authorization; an episode that refuses it, fails or is slow keeps the slide's still, and the recap goes on.
 */
export function useEpisodeRecapVideo(options: {
  /** Ask for licences (the film being watched is protected): with the viewer's authorization and the player's parameters. */
  drm?: { authorizationKey: () => Promise<string>; parameters?: Record<string, unknown> } | null;
  /** Sound under the moments when the viewer never chose (`recapSound` / `features.recapSound`). */
  defaultSound: boolean;
  /** The film's `startBitrate` (EYF-1003): moments start at it, within the recap's 720p. */
  startBitrate?: number | null;
}) {
  const { drm, defaultSound, startBitrate } = options;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const player = useRef<{ api: ShakaPlayerApi; stream: string | null; loading: Promise<boolean> | null } | null>(null);
  // Streams that would not play in this recap: their slides keep the still without trying again.
  const failed = useRef(new Set<string>());
  const open = useRef(false);
  const [frame, setFrame] = useState<RecapVideoFrame | null>(null);
  const [showing, setShowing] = useState(false);
  const [sound, setSoundState] = useState(false);
  const soundRef = useRef(false);
  const audible = useRef(false);
  const fading = useRef<number | null>(null);
  const paused = useRef(false);
  const current = useRef<{ until: number; animation: Animation | null } | null>(null);
  // Read when an episode loads, so the newest authorization is the one sent.
  const drmRef = useRef(drm);
  useEffect(() => {
    drmRef.current = drm;
  }, [drm]);
  const startBitrateRef = useRef(startBitrate);
  useEffect(() => {
    startBitrateRef.current = startBitrate;
  }, [startBitrate]);

  const fadeTo = useCallback((to: number, ms: number) => {
    const video = videoRef.current;
    if (!video) return;
    if (fading.current !== null) cancelAnimationFrame(fading.current);
    fading.current = null;
    if (to > 0) video.muted = false;
    const from = video.volume;
    const started = performance.now();
    const step = () => {
      const t = ms > 0 ? Math.min(1, (performance.now() - started) / ms) : 1;
      video.volume = from + (to - from) * t;
      if (t < 1) fading.current = requestAnimationFrame(step);
      else {
        fading.current = null;
        if (to === 0) video.muted = true;
      }
    };
    step();
  }, []);

  const silence = useCallback(() => {
    audible.current = false;
    if (fading.current !== null) cancelAnimationFrame(fading.current);
    fading.current = null;
    const video = videoRef.current;
    if (video) {
      video.muted = true;
      video.volume = 0;
    }
  }, []);

  /** Loads `stream` at `from` on the recap's player (made on first use); false when it cannot play. */
  const loadAt = useCallback(async (stream: string, from: number): Promise<boolean> => {
    const video = videoRef.current;
    if (!video || failed.current.has(stream)) return false;
    try {
      if (!player.current) {
        const shaka = await loadShaka();
        if (!open.current) return false;
        const api = new shaka.Player();
        await api.attach(video);
        api.configure({
          restrictions: { maxHeight: RECAP_VIDEO_MAX_HEIGHT },
          streaming: { bufferingGoal: 8, rebufferingGoal: 1, retryParameters: { maxAttempts: 1 } },
          manifest: { retryParameters: { maxAttempts: 1 } },
        });
        const licence = drmRef.current;
        if (licence) configureDrm(api, shaka, stream, () => (drmRef.current ?? licence).authorizationKey(), () => drmRef.current?.parameters ?? {});
        player.current = { api, stream: null, loading: null };
      }
      const p = player.current;
      if (p.stream === stream) {
        video.currentTime = from;
        return true;
      }
      const licence = drmRef.current;
      // The licence servers are per stream: point them at this episode's (the token filter set up once stays).
      if (licence) p.api.configure({ drm: drmServers(stream) });
      const format = licence ? manifestFormatFor(true, await probeKeySystems()) : "dash";
      // Starts at the film's startBitrate instead of Shaka's 1 Mbps guess; the 720p restriction still applies.
      const abr = startupAbr(startBitrateRef.current);
      if (abr) p.api.configure({ abr });
      p.stream = stream;
      await p.api.load(streamManifestUrl(stream, format), from);
      return open.current;
    } catch {
      failed.current.add(stream);
      if (player.current) player.current.stream = null;
      return false;
    }
  }, []);

  const begin = useCallback(() => {
    open.current = true;
    failed.current.clear();
    const startWithSound = readSound() ?? defaultSound;
    soundRef.current = startWithSound;
    setSoundState(startWithSound);
    paused.current = false;
    silence();
  }, [defaultSound, silence]);

  const show = useCallback(
    (card: HTMLElement, slide: RecapSlide, slideSeconds: number, dir: 1 | -1) => {
      const video = videoRef.current;
      setShowing(false);
      const moment = episodeMoment(slide, slideSeconds);
      if (!video || !moment || !open.current || failed.current.has(moment.stream)) {
        setFrame(null);
        return () => {};
      }
      const measure = () => setFrame({ left: card.offsetLeft, top: card.offsetTop, width: card.offsetWidth, height: card.offsetHeight, dir });
      measure();
      const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
      resize?.observe(card);
      const animation =
        typeof video.animate === "function"
          ? video.animate(floatKeyframes(dir), { delay: LAND_MS, duration: (slideSeconds + 1) * 1000, easing: "ease-in-out", fill: "both" })
          : null;
      if (paused.current) animation?.pause();
      current.current = { until: moment.until, animation };

      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const landed = performance.now() + LAND_MS;
      // No frame in time: the still stays for this slide.
      const giveUp = setTimeout(() => {
        if (!stopped && !audible.current) {
          stopped = true;
          video.pause();
          setFrame(null);
        }
      }, START_TIMEOUT_MS);
      const appear = () => {
        if (stopped) return;
        clearTimeout(giveUp);
        setShowing(true);
        audible.current = true;
        if (soundRef.current) fadeTo(RECAP_SOUND_VOLUME, FADE_IN_MS);
      };
      const reveal = () => {
        if (stopped) return;
        const wait = landed - performance.now();
        if (wait > 0) timer = setTimeout(appear, wait);
        else appear();
      };
      const onTimeUpdate = () => {
        if (stopped) return;
        if (audible.current && video.currentTime >= moment.until - FADE_OUT_SECONDS) {
          audible.current = false;
          if (!video.muted) fadeTo(0, FADE_OUT_SECONDS * 1000);
        }
        if (video.currentTime >= moment.until && !video.paused) video.pause();
      };
      video.addEventListener("timeupdate", onTimeUpdate);
      void loadAt(moment.stream, moment.from).then((ok) => {
        if (stopped) return;
        if (!ok) {
          clearTimeout(giveUp);
          setFrame(null);
          return;
        }
        if (!paused.current) void video.play().catch(() => {});
        // Revealed on a frame actually painted at the moment.
        const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
        if (typeof v.requestVideoFrameCallback === "function") v.requestVideoFrameCallback(reveal);
        else video.addEventListener("playing", reveal, { once: true });
      });

      return () => {
        stopped = true;
        clearTimeout(giveUp);
        if (timer) clearTimeout(timer);
        resize?.disconnect();
        animation?.cancel();
        video.removeEventListener("playing", reveal);
        video.removeEventListener("timeupdate", onTimeUpdate);
        silence();
        video.pause();
        if (current.current?.animation === animation) current.current = null;
        setShowing(false);
      };
    },
    [loadAt, fadeTo, silence],
  );

  const setPaused = useCallback((next: boolean) => {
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
  }, []);

  const setSound = useCallback(
    (on: boolean) => {
      soundRef.current = on;
      setSoundState(on);
      writeSound(on);
      if (!audible.current) return;
      fadeTo(on ? RECAP_SOUND_VOLUME : 0, on ? FADE_IN_MS : 200);
    },
    [fadeTo],
  );

  /** The recap closed: the episode player goes away with everything it loaded. */
  const end = useCallback(async () => {
    open.current = false;
    current.current = null;
    setFrame(null);
    setShowing(false);
    silence();
    const p = player.current;
    player.current = null;
    if (p) await p.api.destroy().catch(() => {});
  }, [silence]);

  const control = useMemo<RecapVideoControl>(() => ({ show, setPaused, sound, setSound }), [show, setPaused, sound, setSound]);
  return { videoRef, frame, showing, begin, end, control };
}
