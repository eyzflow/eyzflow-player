import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./EYZFlowPlayer.css";
import { useShaka } from "../lib/use-shaka";
import { useCast } from "../lib/use-cast";
import { matchingTrack } from "../lib/media-tracks";
import { fetchPlayerConfig } from "../lib/remote-config";
import { DEFAULT_CONFIG, type PlayerConfig } from "../lib/config-types";
import { ControlBar } from "./controls/ControlBar";
import { adCountdownLabel } from "../lib/ad-countdown";
import { unmuteLabel } from "../lib/autoplay";
import { skipButtonFor, skipSignalLabel, type StreamSignal } from "../lib/stream-signals";
import { highlightToStream, highlightView, type PlaybackMode } from "../lib/highlight";
import { ViewerAuthorization, type GetAuthorization } from "../lib/viewer-authorization";
import { overlayMoment, type SignalOverlayContext } from "../lib/signal-overlay";
import { cornerVideoSize, endScreenLabels, endScreenPhase, endScreenSettings, type EndScreenItem, type EndScreenOptions } from "../lib/end-screen";
import { EndScreen } from "./EndScreen";
import { PlayerOverlay } from "./PlayerOverlay";
import { Icon, type IconName } from "./controls/icons";
import { toggleFullscreen } from "../lib/fullscreen";
import type { PlaybackLimitError } from "../lib/playback-session";
import type { PlayerLicenseError } from "../lib/license";
import { STREAM_CDN_ORIGIN } from "../lib/api";
import { defaultThumbnailsUrl } from "../lib/playback-preferences";
import { readSubtitleSize, saveSubtitleSize, subtitleScale, type SubtitleSize } from "../lib/subtitle-size";
import { seekSteps as resolveSeekSteps, type PlayerSeekConfig } from "../lib/seek-steps";
import { SeekButtons, SeekIcon } from "./controls/SeekButtons";
import { BackButton } from "./controls/BackButton";
import { completedRatio, eyzflowWatchHistoryStore, WatchProgressRecorder, type WatchProgressStore } from "../lib/watch-progress";
import { condenseRecapSlides, loadRecap, recapLabels, recapLanguages, slidesUpTo, type Recap } from "../lib/recap";
import { isLongBreak, RECAP_PROMINENT_SECONDS, recapOffer } from "../lib/recap-offer";
import { RecapSlideshow } from "./RecapSlideshow";
import { controlsScale } from "../lib/controls-scale";
import { recapHasEpisodeMoments, recapPlaysVideo } from "../lib/recap-video";
import { useRecapVideo } from "./use-recap-video";
import { useEpisodeRecapVideo } from "./use-episode-recap-video";
import { EpisodesPanel } from "./EpisodesPanel";
import {
  episodeBadge,
  episodeDisplayTitle,
  episodeLabels,
  episodeNeighbours,
  episodeSeasonRecap,
  episodeStartTime,
  loadSeriesEpisodes,
  sortEpisodes,
  type EpisodeChangeContext,
  type EpisodeItem,
} from "../lib/episodes";

function mergeConfig(
  base: PlayerConfig,
  patch?: Partial<PlayerConfig>,
): PlayerConfig {
  return {
    ...base,
    ...patch,
    theme: { ...base.theme, ...patch?.theme },
    features: { ...base.features, ...patch?.features },
    cast: patch?.cast ?? base.cast,
    ads: patch?.ads ?? base.ads,
    endScreen: patch?.endScreen ? { ...base.endScreen, ...patch.endScreen } : base.endScreen,
    skipButtonTypes: patch?.skipButtonTypes
      ? { ...base.skipButtonTypes, ...patch.skipButtonTypes }
      : base.skipButtonTypes,
    seek: patch?.seek ? { ...base.seek, ...patch.seek } : base.seek,
    watchProgress: patch?.watchProgress ? { ...base.watchProgress, ...patch.watchProgress } : base.watchProgress,
    drm: patch?.drm
      ? { ...base.drm, ...patch.drm, parameters: { ...base.drm?.parameters, ...patch.drm.parameters } }
      : base.drm,
  };
}

export type EYZFlowPlayerAnalyticsOptions = {
  /** Add CMCD data (with the analytics impression id) to manifest and segment requests, so CDN logs can be joined. */
  cmcd?: boolean;
};

export type EYZFlowPlayerProps = {
  streamId: string;
  /**
   * The organisation's player key (pk_…, from the dashboard: Player → Keys). The player checks it for this site before
   * playing; it also turns on playback quality analytics when the key has them on.
   */
  playerKey?: string;
  /** Playback quality analytics, with a player key. `false` turns them off for this player. Default on. */
  analytics?: boolean | EYZFlowPlayerAnalyticsOptions;
  /** The player key check refused this site or key (the player shows an error instead of the video). */
  onLicenseError?: (error: PlayerLicenseError) => void;
  /** Fetch remote config by ID from the eyzflow API */
  configId?: string;
  /** Inline config — merged over remote config (this wins) */
  config?: Partial<PlayerConfig>;
  /** DRM authorization key for the logged-in user. Required when stream is DRM-protected. */
  drmAuthorizationKey?: string;
  /**
   * The viewer's current authorization, in the same form as `drmAuthorizationKey`. The player asks before each licence
   * request and session heartbeat, and every minute, so a film left open for hours goes on when the first token has run
   * out. Return a valid token at once when you have one, and renew it when it is about to run out. A new value here
   * doesn't restart the film; a new `drmAuthorizationKey` does. Needs `drmAuthorizationKey` for the start.
   */
  getAuthorization?: GetAuthorization;
  /**
   * The storefront the viewer watches on (else `drm.parameters.storefront_id` from the config). With it the player
   * opens a playback session, so the plan's stream and device limits apply, and heartbeats it while playing.
   */
  storefrontId?: string;
  /** Shown in the viewer's device list, e.g. "Living room". */
  deviceName?: string;
  /**
   * The offer (film or episode) `streamId` plays. With `drmAuthorizationKey` and `storefrontId`, the player reports
   * the seconds the viewer watched for licensor royalties. Leave it out for trailers.
   */
  offerId?: string;
  /**
   * The catalogue entry (film or episode) `streamId` plays. With it the player saves the viewer's position for
   * "Continue watching": to `watchProgressStore`, or else, with `drmAuthorizationKey` and `storefrontId`, to the EYZFlow
   * watch history. Leave it out for trailers.
   */
  catalogueId?: string;
  /**
   * Where watch progress goes instead of the EYZFlow watch history, e.g. the app's own backend. `null` saves nothing.
   * Needs `catalogueId`.
   */
  watchProgressStore?: WatchProgressStore | null;
  /** A stream or device limit was reached, or the viewer was signed out on this device. */
  onLimitReached?: (limit: PlaybackLimitError) => void;
  /** Override isProtected (default comes from config) */
  isProtected?: boolean;
  autoPlay?: boolean;
  controls?: boolean;
  /** Fill parent container instead of 16:9 aspect ratio */
  fill?: boolean;
  /**
   * Playback entered an intro, recap or credits signal marked on the stream (Stream → Signals), or left one (null).
   * For example, offer the next episode when `closing_credits` starts.
   */
  onSignal?: (signal: StreamSignal | null) => void;
  /**
   * The app's own UI over the player while playback is in a signal (e.g. three similar films at the closing credits)
   * or after the film ended. Return null to show nothing. It is drawn inside the player, so it stays in fullscreen,
   * above the video and subtitles and below the control bar; the skip button hides while it shows. Not during an ad.
   */
  renderOverlay?: (context: SignalOverlayContext) => React.ReactNode;
  /**
   * The built-in end screen: "Up next" with a countdown and a row of films the app passes, over the closing credits
   * (shrunk into a corner) or after the film. A picked film plays in place; `onSelect` hears it and can prevent it.
   * The config's `features.endScreen` and `endScreen` settings apply where this leaves them out. `renderOverlay`
   * wins when it returns something.
   */
  endScreen?: EndScreenOptions;
  /**
   * The series' episodes, for the Next episode button, the Episodes panel and the end screen's "Up next" (EYF-557).
   * Left out, the player finds them itself from `catalogueId` and `storefrontId` (the content API); `false` turns the
   * episode controls off.
   */
  episodes?: EpisodeItem[] | false;
  /**
   * The viewer picked another episode (Next episode, the Episodes panel, "Up next", Shift+N / Shift+P). Without
   * `preventDefault()` the player plays it in place, from the viewer's saved position, as if the app had passed its
   * `streamId`, `catalogueId` and `offerId`; update your URL here. With it, the switch is yours (e.g. an episode the
   * viewer still has to buy).
   */
  onEpisodeChange?: (episode: EpisodeItem, context: EpisodeChangeContext) => void;
  /** The film's title, shown on the TV and in the Cast media controls while casting. */
  title?: string;
  /**
   * Shows a back button at the top left, before the title, that calls this: the app's way out of the player (e.g.
   * `router.back()`). It fades with the controls, and stays during an ad or an error.
   */
  onBack?: () => void;
  /** The back button's accessible name and tooltip, in the app's language. Default "Back". */
  backLabel?: string;
  /** The film's poster image URL, shown on the TV and in the Cast media controls while casting. */
  poster?: string;
  /**
   * Audio language to start in when the stream has it (BCP 47, e.g. "de"); otherwise the stream's default. Read when a
   * stream loads.
   */
  preferredAudioLanguage?: string;
  /**
   * Subtitles to show from the start when the stream has them in this language (BCP 47, e.g. "de"); otherwise none.
   * The viewer can still change them. Read when a stream loads.
   */
  preferredSubtitleLanguage?: string;
  /** Highest bitrate the player picks, in bits per second (video and audio together). Overrides `maxBitrate` in the config. */
  maxBitrate?: number;
  /**
   * The bitrate the player starts at, in bits per second, before it has measured the network, e.g. 20000000 to start
   * background videos at the top quality. Quality still adapts after the start. Overrides `startBitrate` in the config.
   */
  startBitrate?: number;
  /** Size of the control bar's icons and text, 1–2 (1 = standard). Overrides the config's `theme.controlsScale`. */
  controlsScale?: number;
  /**
   * Seek bar thumbnails: `true` (default) uses the stream's own thumbnails track, a string is the URL of a WebVTT
   * sprite track, `false` turns them off. The config's `features.thumbnails: false` turns them off too.
   */
  thumbnails?: boolean | string;
  /**
   * How far ← / → (`arrowKeySeconds`, default 5) and the back and forward buttons, J and L (`buttonSeconds`, default
   * 10) jump, in whole seconds. Overrides the config's `seek`.
   */
  seekSteps?: PlayerSeekConfig;
  /**
   * Recap: the story so far as a slideshow, from the stream's `recaps/index.json` on the stream CDN. `true` (default)
   * looks for the stream's own recap in the viewer's language, a string is the URL of a recap VTT, `false` turns it
   * off. The config's `features.recap: false` turns it off too. A stream without a recap shows no button.
   */
  recap?: boolean | string;
  /**
   * The recap plays each slide's moment of the film on its photo instead of the still: from the main stream, muted,
   * fading in over the still once it plays, never past the viewer's position. Overrides the config's
   * `features.recapVideo` (default off). A season recap plays its slides' moments from the episodes they name (`&s=`,
   * EYF-542); a stream with ads, or a viewer who asked for reduced motion gets stills.
   */
  recapVideo?: boolean;
  /**
   * With recap video, whether the film's sound plays quietly under the moments when the viewer never chose: a speaker
   * button in the recap toggles it, and the viewer's choice is remembered on the device. Overrides the config's
   * `features.recapSound` (default off).
   */
  recapSound?: boolean;
  /**
   * When the viewer last watched this film (a date, ISO string or milliseconds). Resuming 3 or more days later, the
   * Recap button shows prominently for the first seconds.
   */
  lastWatchedAt?: string | number | Date;
  /**
   * A recap of the episodes before (the URL of a recap VTT), offered at the start of this episode: in its first
   * 5 minutes, prominently at first.
   */
  seasonRecap?: string;
  /**
   * Open the film's recap as soon as the film stands at its start position, e.g. after a Recap button on the app's film
   * page (see `findRecapOffer`). Once per stream, only for `streamId`, and only in the first seconds of playback: a
   * stream without a recap just plays. Closing it plays on. Clear it once `onRecapOpen` fires, so a remount doesn't open
   * it again.
   */
  openRecapOnStart?: boolean;
  /** The viewer opened the recap (the film pauses). `slides` is how many show: those up to the viewer's position, at most 12. */
  onRecapOpen?: (recap: { language: string | null; title: string | null; slides: number }) => void;
  /** The viewer closed the recap; the film plays on. */
  onRecapClose?: () => void;
  /** Where `streamId` starts, in seconds, e.g. to resume. A stream the end screen picks starts at the beginning. */
  startTime?: number;
  /**
   * `"highlight"` plays only the stream's highlight (its most catchy part, marked in Stream → Signals), e.g. as a
   * preview: from its start to its end, with the seek bar covering only the highlight. At its end playback pauses
   * (`onHighlightEnd`), or starts the highlight again when the config's `features.loop` is on. It starts muted
   * (`highlightMuted`); the viewer can turn the sound on. No ads, skip buttons, recap, end screen or Chromecast, and
   * no watch progress or watched seconds are saved. A stream without a highlight plays like any other. Changing it
   * reloads the stream from `startTime`. Default `"full"`.
   */
  playback?: PlaybackMode;
  /** With `playback: "highlight"`: start the highlight muted. Default true; the viewer can always turn the sound on. */
  highlightMuted?: boolean;
  /** With `playback: "highlight"`: the highlight played to its end and paused there (not when looping). */
  onHighlightEnd?: () => void;
  /** About four times a second while the content plays, and after a seek. Not during an ad. */
  onTimeUpdate?: (time: number, duration: number) => void;
  /** The viewer paused the content (not an ad break or the end). */
  onPause?: (time: number) => void;
  /** A seek finished at `time`. */
  onSeeked?: (time: number) => void;
  /** The stream played to its end. */
  onEnded?: () => void;
  onError?: (msg: string) => void;
  onReady?: () => void;
};

export function EYZFlowPlayer({
  streamId: streamIdProp,
  playerKey,
  analytics: analyticsProp,
  onLicenseError,
  configId,
  config: configProp,
  drmAuthorizationKey,
  getAuthorization,
  storefrontId,
  deviceName,
  offerId: offerIdProp,
  catalogueId: catalogueIdProp,
  watchProgressStore,
  onLimitReached,
  isProtected: isProtectedProp,
  autoPlay: autoPlayProp,
  controls: controlsProp,
  fill = false,
  onSignal,
  renderOverlay,
  endScreen: endScreenProp,
  episodes: episodesProp,
  onEpisodeChange,
  title,
  onBack,
  backLabel = "Back",
  poster,
  preferredAudioLanguage,
  preferredSubtitleLanguage,
  maxBitrate,
  startBitrate,
  controlsScale: controlsScaleProp,
  thumbnails = true,
  seekSteps: seekStepsProp,
  recap: recapProp = true,
  recapVideo: recapVideoProp,
  recapSound: recapSoundProp,
  lastWatchedAt: lastWatchedAtProp,
  seasonRecap: seasonRecapProp,
  openRecapOnStart = false,
  onRecapOpen,
  onRecapClose,
  startTime: startTimeProp,
  playback = "full",
  highlightMuted = true,
  onHighlightEnd,
  onTimeUpdate,
  onPause,
  onSeeked,
  onEnded,
  onError,
  onReady,
}: EYZFlowPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // An episode the viewer picked plays in place as if the app had passed it, until the app passes another `streamId`.
  const [episodePick, setEpisodePick] = useState<{ from: string; episode: EpisodeItem; startTime?: number } | null>(null);
  const pickedEpisode = episodePick?.from === streamIdProp ? episodePick : null;
  const streamId = pickedEpisode?.episode.streamId ?? streamIdProp;
  const catalogueId = pickedEpisode ? pickedEpisode.episode.catalogueId : catalogueIdProp;
  const offerId = pickedEpisode ? pickedEpisode.episode.offerId : offerIdProp;
  const startTime = pickedEpisode ? pickedEpisode.startTime : startTimeProp;
  const lastWatchedAt = pickedEpisode ? undefined : lastWatchedAtProp;
  const seasonRecap = pickedEpisode
    ? episodeSeasonRecap(pickedEpisode.episode, [preferredSubtitleLanguage, preferredAudioLanguage, typeof navigator !== "undefined" ? navigator.language : undefined])
    : seasonRecapProp;
  const [remoteConfig, setRemoteConfig] = useState<PlayerConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(!!configId);

  // Derived during render so DRM parameters are available on the first load.
  const config = useMemo(
    () => mergeConfig(remoteConfig ?? DEFAULT_CONFIG, configProp),
    [remoteConfig, configProp],
  );

  useEffect(() => {
    if (!configId) return;
    let cancelled = false;
    setConfigLoading(true);
    fetchPlayerConfig(configId)
      .then((remote) => { if (!cancelled) setRemoteConfig(remote); })
      .catch(() => { if (!cancelled) setRemoteConfig(null); })
      .finally(() => { if (!cancelled) setConfigLoading(false); });
    return () => { cancelled = true; };
  }, [configId]);

  const resolved = {
    isProtected: isProtectedProp ?? config.isProtected,
    autoPlay: autoPlayProp ?? config.features.autoPlay,
    controls: controlsProp ?? config.features.controls,
  };

  // Value-keyed so an inline `config` prop doesn't tear down playback each render.
  const mergedDrmParameters = storefrontId
    ? { ...config.drm?.parameters, storefront_id: storefrontId }
    : config.drm?.parameters;
  const drmParametersKey = mergedDrmParameters
    ? JSON.stringify(mergedDrmParameters)
    : "";
  const drmParameters = useMemo(
    () =>
      drmParametersKey
        ? (JSON.parse(drmParametersKey) as Record<string, unknown>)
        : undefined,
    [drmParametersKey],
  );

  // A stream the end screen picked plays in place, until the app passes another `streamId`.
  const [picked, setPicked] = useState<{ from: string; streamId: string; title: string; poster?: string } | null>(null);
  const playingStreamId = picked?.from === streamId ? picked.streamId : streamId;
  const thumbnailsUrl =
    thumbnails === false || config.features.thumbnails === false
      ? undefined
      : typeof thumbnails === "string"
        ? thumbnails
        : defaultThumbnailsUrl(STREAM_CDN_ORIGIN, playingStreamId);

  // Only the highlight of the app's stream (`playback: "highlight"`); a picked film plays in full.
  const highlightRequested = playback === "highlight" && playingStreamId === streamId;
  // While only the highlight plays (a preview), no watch progress is saved; set once the stream turns out to have one.
  const playingHighlightRef = useRef(false);
  // Watch progress ("Continue watching") of the app's film. A film the end screen picked is another entry: not saved.
  const recordingCatalogueId = playingStreamId === streamId ? catalogueId : undefined;
  const watchStorefrontId = typeof mergedDrmParameters?.storefront_id === "string" ? mergedDrmParameters.storefront_id : undefined;

  const [authorization] = useState(() => new ViewerAuthorization());
  // Before the effects that make requests, so they see the app's newest values.
  useEffect(() => authorization.update(drmAuthorizationKey, getAuthorization));

  // The series' episodes: the app's list, else found from the app's episode on the storefront (EYF-557).
  const episodesLanguage = preferredSubtitleLanguage ?? preferredAudioLanguage ?? null;
  const [foundSeries, setFoundSeries] = useState<{ key: string; seriesTitle: string; episodes: EpisodeItem[] } | null>(null);
  const seriesKey = episodesProp === undefined && catalogueIdProp && watchStorefrontId ? `${watchStorefrontId}|${catalogueIdProp}|${episodesLanguage ?? ""}` : null;
  useEffect(() => {
    if (!seriesKey || !catalogueIdProp || !watchStorefrontId) return;
    const controller = new AbortController();
    void loadSeriesEpisodes({
      storefrontId: watchStorefrontId,
      catalogueId: catalogueIdProp,
      authorization: drmAuthorizationKey,
      language: episodesLanguage,
      signal: controller.signal,
    }).then((found) => {
      if (!controller.signal.aborted && found) setFoundSeries({ key: seriesKey, ...found });
    });
    return () => controller.abort();
    // The token is read once per series: a renewed one does not reload the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seriesKey]);
  const seriesEpisodes = useMemo(
    () => (episodesProp === false ? [] : Array.isArray(episodesProp) ? sortEpisodes(episodesProp) : foundSeries?.key === seriesKey ? foundSeries.episodes : []),
    [episodesProp, foundSeries, seriesKey],
  );
  const seriesTitle = Array.isArray(episodesProp) ? undefined : foundSeries?.key === seriesKey ? foundSeries.seriesTitle : undefined;
  const neighbours = useMemo(() => episodeNeighbours(seriesEpisodes, { catalogueId, streamId }), [seriesEpisodes, catalogueId, streamId]);
  const episodeTexts = episodeLabels(episodesLanguage);
  const [episodesOpen, setEpisodesOpen] = useState(false);
  const playEpisode = useCallback(
    (episode: EpisodeItem, source: EpisodeChangeContext["source"]) => {
      let prevented = false;
      onEpisodeChange?.(episode, { source, preventDefault: () => { prevented = true; } });
      setEpisodesOpen(false);
      if (prevented) return;
      setEpisodePick({ from: streamIdProp, episode, startTime: episodeStartTime(episode) });
    },
    [onEpisodeChange, streamIdProp],
  );
  // The end screen's "Up next" is the next episode when the app names none.
  const endScreen = useMemo<EndScreenOptions | undefined>(() => {
    const next = neighbours.next;
    if (!next || endScreenProp?.nextUp || endScreenProp?.enabled === false) return endScreenProp;
    return {
      ...endScreenProp,
      nextUp: {
        streamId: next.streamId,
        title: episodeDisplayTitle(next, episodeTexts) || episodeBadge(next),
        poster: next.image,
        description: next.description,
        badge: episodeBadge(next),
        data: { eyzflowEpisode: next },
      },
    };
  }, [neighbours.next, endScreenProp, episodeTexts]);
  const progressStoreRef = useRef<WatchProgressStore | null>(null);
  const startTimeRef = useRef(startTime);
  const completedRatioRef = useRef(completedRatio(undefined));
  const appCallbacks = useRef({ onTimeUpdate, onPause, onSeeked, onEnded });
  // Before the effects below, so a recorder made in the same commit already sees them.
  useEffect(() => {
    progressStoreRef.current =
      watchProgressStore !== undefined
        ? watchProgressStore
        : drmAuthorizationKey && watchStorefrontId
          ? eyzflowWatchHistoryStore({
              storefrontId: watchStorefrontId,
              // Read at each save: the newest one.
              get authorization() {
                return authorization.current ?? drmAuthorizationKey;
              },
            })
          : null;
    startTimeRef.current = startTime;
    completedRatioRef.current = completedRatio(config.watchProgress?.completedPercent);
    appCallbacks.current = { onTimeUpdate, onPause, onSeeked, onEnded };
  });
  useEffect(() => {
    currentStreamRef.current = playingStreamId;
  }, [playingStreamId]);
  const recorderRef = useRef<WatchProgressRecorder | null>(null);
  useEffect(() => {
    if (!recordingCatalogueId) return;
    const recorder = new WatchProgressRecorder({
      catalogueId: recordingCatalogueId,
      offerId,
      store: () => progressStoreRef.current,
      startTime: startTimeRef.current,
      completedRatio: () => completedRatioRef.current,
    });
    recorderRef.current = recorder;
    recorder.start();
    return () => {
      recorder.stop();
      if (recorderRef.current === recorder) recorderRef.current = null;
    };
  }, [streamId, recordingCatalogueId, offerId]);

  // The player's events reach the recorder and then the app; none fire during an ad.
  // Where playback started on this load, per stream, so the Recap button knows how long the viewer has been watching.
  const [playbackStart, setPlaybackStart] = useState<{ streamId: string; position: number } | null>(null);
  const currentStreamRef = useRef(streamId);
  const handleTimeUpdate = useCallback((time: number, total: number) => {
    const current = currentStreamRef.current;
    setPlaybackStart((prev) => (prev?.streamId === current ? prev : { streamId: current, position: time }));
    if (!playingHighlightRef.current) recorderRef.current?.report(time, total);
    appCallbacks.current.onTimeUpdate?.(time, total);
  }, []);
  const handlePause = useCallback((time: number) => {
    if (!playingHighlightRef.current) recorderRef.current?.checkpoint(time);
    appCallbacks.current.onPause?.(time);
  }, []);
  const loadedRef = useRef(false);
  const handleSeeked = useCallback((time: number) => {
    // The player's own move to the start position is not the viewer seeking.
    if (loadedRef.current && !playingHighlightRef.current) recorderRef.current?.seeked(time);
    appCallbacks.current.onSeeked?.(time);
  }, []);
  const handleEnded = useCallback(() => {
    if (!playingHighlightRef.current) recorderRef.current?.finish();
    appCallbacks.current.onEnded?.();
  }, []);

  const shaka = useShaka({
    authorization,
    streamId: playingStreamId,
    // The <video> only renders once the remote config is in.
    deferLoad: configLoading,
    isProtected: resolved.isProtected,
    drmAuthorizationKey,
    drmParameters,
    deviceName,
    playerKey,
    configId,
    analytics: analyticsProp !== false,
    cmcd: typeof analyticsProp === "object" && analyticsProp.cmcd === true,
    // A film the end screen picked is another offer: it reports nothing. Nor does a highlight (see use-shaka).
    offerId: playingStreamId === streamId ? offerId : undefined,
    onLicenseError,
    // A picked stream starts at once, whatever the config says.
    // A stream the end screen picked, or an episode the viewer picked, plays at once.
    autoPlay: resolved.autoPlay || playingStreamId !== streamId || !!pickedEpisode,
    muted: config.features.muted,
    loop: config.features.loop,
    // Both the Ads switch and a tag are needed: the switch turns ads off without losing the tag. None in a highlight
    // (see use-shaka).
    adTagUrl: (config.features.ads && config.ads?.adTagUrl.trim()) || undefined,
    adCountdown: config.features.adCountdown !== false,
    adCountdownSeconds: config.ads?.countdownSeconds,
    onSignal,
    onReady,
    onError,
    onLimitReached,
    preferredAudioLanguage,
    preferredSubtitleLanguage,
    maxBitrate: maxBitrate ?? config.maxBitrate,
    startBitrate: startBitrate ?? config.startBitrate,
    // A custom track belongs to the app's stream, not to one the end screen picked.
    thumbnailsUrl: typeof thumbnails === "string" && playingStreamId !== streamId ? undefined : thumbnailsUrl,
    startTime: playingStreamId === streamId ? startTime : undefined,
    highlightOnly: highlightRequested,
    highlightMuted,
    onHighlightEnd,
    onTimeUpdate: handleTimeUpdate,
    onPause: handlePause,
    onSeeked: handleSeeked,
    onEnded: handleEnded,
  });
  const loaded = shaka.state === "ready";
  useEffect(() => {
    loadedRef.current = loaded;
    // Each load starts over from `startTime` (a new token reloads the stream): not the viewer's position until it's there.
    if (!loaded) recorderRef.current?.reload();
  }, [loaded]);

  // Chromecast: while a session is open the TV plays, and the controls below drive it instead of the <video>.
  const cast = useCast({
    // The TV would play the whole film: no casting a highlight.
    enabled: config.features.chromecast && !configLoading && !(highlightRequested && shaka.highlight),
    config: config.cast,
    streamId: playingStreamId,
    ready: shaka.loadedStreamId === playingStreamId,
    start: () => ({
      accessToken: shaka.castAccessToken(),
      startTime: shaka.videoRef.current?.currentTime ?? shaka.currentTime,
      playing: shaka.playing,
      textLanguage: shaka.captionsVisible ? (shaka.activeTextTrack?.language ?? null) : null,
      audioLanguage: shaka.activeAudio?.language ?? null,
      audioLabel: shaka.activeAudio?.label ?? null,
      // A film the end screen picked has its own title and poster.
      title: picked?.from === streamId ? picked.title : title,
      poster: picked?.from === streamId ? picked.poster : poster,
    }),
    onStart: shaka.pause,
    onEnd: (position, wasPlaying, tracks) => {
      // The TV's last subtitle (or none) and audio carry back, so a switch made while casting stays.
      if (tracks) {
        if (!tracks.text) {
          if (shaka.captionsVisible) shaka.disableCaptions();
        } else {
          const text = matchingTrack(shaka.textTracks, tracks.text);
          if (text && (!shaka.captionsVisible || text.id !== shaka.activeTextTrack?.id)) shaka.selectTextTrack(text);
        }
        const audio = tracks.audio && matchingTrack(shaka.audioOptions, tracks.audio);
        if (audio && audio.id !== shaka.activeAudio?.id) shaka.selectAudio(audio);
      }
      shaka.seek(position);
      if (wasPlaying) shaka.play();
    },
  });
  const casting = cast.casting;
  const media = casting ? cast : shaka;

  const { activeSignal, skipSignal, adPlaying, state, renewing, ended, hasClosingCredits, hasThumbnails, getThumbnail } = shaka;
  // Loading again for a new licence shows the spinner; for everything else the stream stays ready.
  const overlayState = renewing ? "loading" : state;
  const { seek, play, pause, playing, currentTime, duration } = media;
  // Only the highlight plays now: no skip buttons, recap or end screen, and the seek bar covers only the highlight.
  const playingHighlight = highlightRequested && !casting ? shaka.highlight : null;
  useEffect(() => {
    playingHighlightRef.current = !!playingHighlight;
  }, [playingHighlight]);
  const fullBar = { currentTime, duration, buffered: casting ? 0 : shaka.buffered };
  const bar = playingHighlight ? highlightView(playingHighlight, fullBar) : fullBar;
  const seekOnBar = useCallback(
    (time: number) => seek(playingHighlight ? highlightToStream(playingHighlight, time) : time),
    [seek, playingHighlight],
  );
  const thumbnailOnBar = useCallback(
    (time: number) => getThumbnail(playingHighlight ? highlightToStream(playingHighlight, time) : time),
    [getThumbnail, playingHighlight],
  );

  // The browser's video stays still while the TV plays, also when its autoplay comes after the session (a page that
  // rejoins a running session).
  const localPlaying = shaka.playing;
  const pauseLocal = shaka.pause;
  useEffect(() => {
    if (casting && localPlaying) pauseLocal();
  }, [casting, localPlaying, pauseLocal]);

  // Where the TV is while casting is saved, and the app hears it, as from the <video> (e.g. to keep a resume point).
  useEffect(() => {
    if (casting && cast.currentTime > 0) handleTimeUpdate(cast.currentTime, cast.duration);
  }, [casting, cast.currentTime, cast.duration, handleTimeUpdate]);

  // The app's overlay: asked for at a signal or after the end, until dismissed for that moment.
  const moment = overlayMoment(activeSignal, ended);
  const momentKey = moment && `${playingStreamId}:${moment}`;
  const [dismissedMoment, setDismissedMoment] = useState<string | null>(null);
  const overlay =
    renderOverlay && momentKey && momentKey !== dismissedMoment && !adPlaying && state === "ready" && !casting
      ? renderOverlay({
          signal: activeSignal,
          ended,
          controls: { skip: skipSignal, seek, play, pause, dismiss: () => setDismissedMoment(momentKey) },
        })
      : null;
  const overlayShown = overlay !== null && overlay !== undefined && overlay !== false;

  // The built-in end screen, when the app's own overlay shows nothing.
  // The last second counts as the end: credits that run to the end leave their signal a moment before `ended`.
  const endSettings = endScreenSettings(config, endScreen);
  const nearEnd = duration > 0 && currentTime >= duration - 1;
  const endShownPhase =
    endScreen && !playingHighlight && !overlayShown && !adPlaying && state === "ready"
      ? endScreenPhase(endSettings, {
          signal: activeSignal,
          ended: ended || nearEnd,
          position: currentTime,
          duration,
          hasClosingCredits,
        })
      : null;
  const endMomentKey = endShownPhase && `${playingStreamId}:${endShownPhase}`;
  const [dismissedEndMoment, setDismissedEndMoment] = useState<string | null>(null);
  const endPhase = endShownPhase && endMomentKey !== dismissedEndMoment ? endShownPhase : null;
  const shrunk = endPhase === "credits" && endSettings.shrinkVideo;
  // The corner video's size, from the player's size and the film's own shape; kept up to date while it shows.
  const [cornerSize, setCornerSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const container = containerRef.current;
    const video = shaka.videoRef.current;
    if (!shrunk || !container || !video) return;
    const measure = () => setCornerSize(cornerVideoSize(container.clientWidth, container.clientHeight, video.videoWidth, video.videoHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    video.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      video.removeEventListener("resize", measure);
    };
  }, [shrunk, shaka.videoRef]);
  const dismissMoment = useCallback(() => {
    if (endMomentKey) setDismissedEndMoment(endMomentKey);
  }, [endMomentKey]);
  const selectEndItem = (item: EndScreenItem, autoplay: boolean) => {
    const episode = (item.data as { eyzflowEpisode?: EpisodeItem } | undefined)?.eyzflowEpisode;
    if (episode) {
      playEpisode(episode, "upNext");
      return;
    }
    let prevented = false;
    endScreen?.onSelect?.(item, { autoplay, preventDefault: () => { prevented = true; } });
    if (!prevented) setPicked({ from: streamId, streamId: item.streamId, title: item.title, poster: item.poster });
  };
  // Esc goes back to the credits, as clicking the shrunk video does.
  useEffect(() => {
    if (!endPhase) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismissMoment();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [endPhase, dismissMoment]);

  // Recap: loaded per stream; a custom URL belongs to the app's stream, not to one the end screen picked.
  const recapEnabled = recapProp !== false && config.features.recap !== false && !playingHighlight;
  const recapUrl = typeof recapProp === "string" && playingStreamId === streamId ? recapProp : undefined;
  const recapLanguagesKey = recapLanguages(preferredSubtitleLanguage, preferredAudioLanguage).join(",");
  // Kept with what it was loaded for, so a recap never outlives its stream, URL or languages.
  const recapKey = `${playingStreamId}|${recapUrl ?? ""}|${recapLanguagesKey}`;
  const [recapData, setRecapData] = useState<{ key: string; recap: Recap } | null>(null);
  useEffect(() => {
    if (!recapEnabled) return;
    const controller = new AbortController();
    void loadRecap({
      cdnOrigin: STREAM_CDN_ORIGIN,
      streamId: playingStreamId,
      url: recapUrl,
      languages: recapLanguagesKey.split(","),
      signal: controller.signal,
    }).then((loaded) => {
      if (!controller.signal.aborted && loaded) setRecapData({ key: recapKey, recap: loaded });
    });
    return () => controller.abort();
  }, [recapEnabled, recapUrl, playingStreamId, recapLanguagesKey, recapKey]);
  const recap = recapEnabled && recapData?.key === recapKey ? recapData.recap : null;

  // The season recap (the episodes before) belongs to the app's stream only.
  const seasonUrl = recapEnabled && seasonRecap && playingStreamId === streamId ? seasonRecap : undefined;
  const [seasonData, setSeasonData] = useState<{ url: string; recap: Recap } | null>(null);
  useEffect(() => {
    if (!seasonUrl) return;
    const controller = new AbortController();
    void loadRecap({ cdnOrigin: STREAM_CDN_ORIGIN, streamId: playingStreamId, url: seasonUrl, languages: [], signal: controller.signal }).then(
      (loaded) => {
        if (!controller.signal.aborted && loaded) setSeasonData({ url: seasonUrl, recap: loaded });
      },
    );
    return () => controller.abort();
  }, [seasonUrl, playingStreamId]);
  const season = seasonUrl && seasonData?.url === seasonUrl ? seasonData.recap : null;

  const [recapOpen, setRecapOpen] = useState<{ streamId: string; recap: Recap; slides: Recap["slides"]; video: boolean; episodes: boolean } | null>(null);
  // The film's own moments on the recap's photos: the <video> is laid over the front photo (see use-recap-video.ts).
  // The moments play in the app's audio language.
  const { selectAudio, currentAudio } = shaka;
  const recapAudio = useMemo(
    () => ({ language: preferredAudioLanguage, current: currentAudio, select: selectAudio }),
    [preferredAudioLanguage, currentAudio, selectAudio],
  );
  const recapVideo = useRecapVideo({ videoRef: shaka.videoRef, hold: shaka.hold, capHeight: shaka.capHeight, segmentsAt: shaka.segmentsAt,
    defaultSound: recapSoundProp ?? config.features.recapSound === true,
    audio: recapAudio,
  });
  const { begin: beginRecapVideo, end: endRecapVideo } = recapVideo;
  // A season recap's moments are earlier episodes': they play on a second player from those episodes' streams (EYF-542).
  const episodeVideo = useEpisodeRecapVideo({
    drm: resolved.isProtected && drmAuthorizationKey ? { authorizationKey: () => authorization.refresh().then(() => authorization.current ?? drmAuthorizationKey), parameters: drmParameters } : null,
    defaultSound: recapSoundProp ?? config.features.recapSound === true,
    startBitrate: startBitrate ?? config.startBitrate,
  });
  const { begin: beginEpisodeVideo, end: endEpisodeVideo, videoRef: episodeVideoRef, frame: episodeFrame, showing: episodeShowing, control: episodeControl } = episodeVideo;
  const adsOn = !!(config.features.ads && config.ads?.adTagUrl.trim());
  const openedRecap = recapOpen?.streamId === playingStreamId ? recapOpen : null;
  const recapShownSlides = openedRecap?.slides ?? null;

  // The signal is the browser video's, which stands still while casting.
  const showSkip =
    config.features.skipButtons !== false && !playingHighlight && !adPlaying && state === "ready" && !overlayShown && !endPhase && !casting && !recapShownSlides;

  // The viewer's subtitle size (Settings), remembered in this browser.
  const [subtitleSize, setSubtitleSize] = useState<SubtitleSize>(() => readSubtitleSize());
  const pickSubtitleSize = useCallback((size: SubtitleSize) => {
    setSubtitleSize(size);
    saveSubtitleSize(size);
  }, []);

  // A short player (a small embed) has no room between the top buttons and the panel: back, play and forward stay in
  // the panel there. CSS can't tell, since the player is a width-only container.
  const [short, setShort] = useState(false);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      const height = entry.contentRect.height;
      setShort(height < SHORT_PLAYER_HEIGHT);
      // The settings menu fits below the top buttons in the player's real height (fill players aren't 16:9).
      container.style.setProperty("--eyz-player-h", `${height}px`);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [configLoading]);

  // Auto-hide controls after 3s of pointer inactivity, but only while playing
  // and no settings menu is open.
  const [hiding, setHiding] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetHideTimer = useCallback(() => {
    setHiding(false);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (config.features.autoHideControls && playing && !menuOpen && !casting) {
      hideTimer.current = setTimeout(() => setHiding(true), 3000);
    }
  }, [config.features.autoHideControls, playing, menuOpen, casting]);

  // Clicks and shortcuts drive the video only while the controls are in charge:
  // not during an ad, the app's overlay or the end screen.
  const controlsActive = resolved.controls && state === "ready" && !adPlaying && !overlayShown && !endPhase && !recapShownSlides;

  // Centre flash after a click or shortcut (play, pause, volume, seek).
  // Seeks flash on their own side, clear of the back, play and forward buttons in the middle.
  const [flash, setFlash] = useState<{ icon: IconName | "replay" | "forward"; text?: string; side?: "left" | "right"; key: number } | null>(null);
  const showFlash = useCallback((icon: IconName | "replay" | "forward", text?: string, side?: "left" | "right") => {
    setFlash((prev) => ({ icon, text, side, key: (prev?.key ?? 0) + 1 }));
  }, []);

  const { videoRef } = shaka;
  const { setVolume, setMuted, toggleCaptions, seekBy, volume, muted } = media;
  const steps = resolveSeekSteps(config.seek, seekStepsProp);

  // Quick presses in one direction add up in the flash ("15 seconds"), as on YouTube.
  const seekRun = useRef<{ direction: number; total: number; at: number } | null>(null);
  const stepBy = useCallback(
    (delta: number, flashIt = true) => {
      if (seekBy(delta) === null) return;
      const direction = Math.sign(delta);
      const now = Date.now();
      const run = seekRun.current;
      const total = run && run.direction === direction && now - run.at < 1000 ? run.total + Math.abs(delta) : Math.abs(delta);
      seekRun.current = { direction, total, at: now };
      if (flashIt) showFlash(delta < 0 ? "replay" : "forward", `${total} seconds`, delta < 0 ? "left" : "right");
    },
    [seekBy, showFlash],
  );
  const seekButtonsOn = config.features.seekButtons !== false;
  // The middle buttons stay out of the picture while the viewer looks for a frame:
  // during a drag on the seek bar, and after a key seek until the pointer moves.
  const [scrubbing, setScrubbing] = useState(false);
  const [keySeeking, setKeySeeking] = useState(false);
  const middleHidden = scrubbing || keySeeking;
  const onPointerActivity = useCallback(() => {
    setKeySeeking(false);
    resetHideTimer();
  }, [resetHideTimer]);
  const togglePlay = useCallback(() => {
    if (playing) pause();
    else play();
    // The middle play button already shows the change when it is on screen.
    if (!seekButtonsOn || hiding || middleHidden) showFlash(playing ? "pause" : "play");
  }, [playing, play, pause, showFlash, seekButtonsOn, hiding, middleHidden]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      resetHideTimer();
      if (!controlsActive || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement;
      const onInput = target.tagName === "INPUT";
      // The seek slider's own arrow step (a tenth of a second) is too small to notice: ← and → jump there too.
      const onSeekSlider = target.classList.contains("eyz-seekbar-input");
      const onButton = target.tagName === "BUTTON";
      const video = videoRef.current;
      if (!video) return;
      const vol = (delta: number) => {
        const next = Math.round(Math.max(0, Math.min(1, volume + delta)) * 100) / 100;
        setVolume(next);
        showFlash(next === 0 ? "volumeOff" : "volumeUp", `${Math.round(next * 100)}%`);
      };
      switch (e.key) {
        case " ":
          if (onButton) return;
          togglePlay();
          break;
        case "k":
          togglePlay();
          break;
        case "j":
          setKeySeeking(true);
          stepBy(-steps.buttons);
          break;
        case "l":
          setKeySeeking(true);
          stepBy(steps.buttons);
          break;
        case "ArrowLeft":
          if (onInput && !onSeekSlider) return;
          setKeySeeking(true);
          stepBy(-steps.arrowKeys);
          break;
        case "ArrowRight":
          if (onInput && !onSeekSlider) return;
          setKeySeeking(true);
          stepBy(steps.arrowKeys);
          break;
        case "ArrowUp":
          if (onInput) return;
          vol(0.05);
          break;
        case "ArrowDown":
          if (onInput) return;
          vol(-0.05);
          break;
        // Shift+N / Shift+P: "N" from a keyboard, "n" with Shift from some remote and automation tools.
        case "n":
        case "N":
          if (!e.shiftKey || !neighbours.next) return;
          playEpisode(neighbours.next, "next");
          break;
        case "p":
        case "P":
          if (!e.shiftKey || !neighbours.previous) return;
          playEpisode(neighbours.previous, "previous");
          break;
        case "m":
          setMuted(!muted);
          showFlash(muted ? "volumeUp" : "volumeOff");
          break;
        case "f":
          void toggleFullscreen(containerRef.current);
          break;
        case "c":
          if (config.features.captions) toggleCaptions();
          break;
        default:
          if (/^[0-9]$/.test(e.key) && bar.duration) {
            setKeySeeking(true);
            seekOnBar((bar.duration * Number(e.key)) / 10);
            break;
          }
          return;
      }
      e.preventDefault();
    },
    [resetHideTimer, controlsActive, videoRef, stepBy, steps.arrowKeys, steps.buttons, setVolume, setMuted, volume, muted, bar.duration, seekOnBar, toggleCaptions, togglePlay, showFlash, config.features.captions, neighbours.next, neighbours.previous, playEpisode],
  );

  useEffect(() => {
    resetHideTimer();
    return () => { if (hideTimer.current) clearTimeout(hideTimer.current); };
  }, [resetHideTimer]);

  // The recap pauses the film and shows the slides up to here; closing it plays on.
  const recapCallbacks = useRef({ onRecapOpen, onRecapClose });
  useEffect(() => {
    recapCallbacks.current = { onRecapOpen, onRecapClose };
  });
  const openRecap = useCallback(
    (which: "film" | "season") => {
      const chosen = which === "season" ? season : recap;
      if (!chosen) return;
      // The season recap is about the episodes before: all of it may show (at most 12, by priority).
      const position = which === "season" ? Number.MAX_SAFE_INTEGER : (videoRef.current?.currentTime ?? currentTime);
      const slides = condenseRecapSlides(chosen.slides, position);
      if (slides.length === 0) return;
      pause();
      const episodes = which === "season" && recapHasEpisodeMoments(slides);
      const video = recapPlaysVideo({
        media: (recapVideoProp ?? config.features.recapVideo) ? "video" : "image",
        season: which === "season",
        episodeMoments: episodes,
        ads: adsOn,
        reducedMotion: typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
      });
      if (video && episodes) beginEpisodeVideo();
      else if (video) beginRecapVideo(position);
      setRecapOpen({ streamId: playingStreamId, recap: chosen, slides, video, episodes: video && episodes });
      recapCallbacks.current.onRecapOpen?.({ language: chosen.language, title: chosen.title, slides: slides.length });
    },
    [recap, season, videoRef, currentTime, pause, playingStreamId, recapVideoProp, config.features.recapVideo, adsOn, beginRecapVideo, beginEpisodeVideo],
  );
  const closeRecap = useCallback(async () => {
    setRecapOpen(null);
    // The film goes back to where the viewer was before it plays on; an earlier episode's player goes away.
    await Promise.all([endRecapVideo(), endEpisodeVideo()]);
    play();
    recapCallbacks.current.onRecapClose?.();
    // Focus goes back to the Recap button (or the player) for the keyboard.
    requestAnimationFrame(() => {
      const container = containerRef.current;
      const button = container?.querySelector<HTMLButtonElement>(".eyz-recap-offer, .eyz-btn--recap");
      (button ?? container)?.focus({ preventScroll: true });
    });
  }, [play, endRecapVideo, endEpisodeVideo]);

  // A recap that goes away without closing (another stream loads) lets playback report again where it is.
  useEffect(() => {
    if (!openedRecap) {
      void endRecapVideo({ restore: false });
      void endEpisodeVideo();
    }
  }, [openedRecap, endRecapVideo, endEpisodeVideo]);

  // The app asked for the recap on start: open it once the film stands at its start position (its first time update)
  // and the recap has loaded. A recap that loads after the first seconds of playback no longer interrupts.
  const recapOnStartFor = useRef<string | null>(null);
  const playedOnStart = playbackStart?.streamId === playingStreamId ? currentTime - playbackStart.position : null;
  useEffect(() => {
    if (!openRecapOnStart || playingStreamId !== streamId || recapOnStartFor.current === streamId) return;
    if (playedOnStart === null || state !== "ready" || adPlaying || casting || recapShownSlides) return;
    if (playedOnStart > RECAP_PROMINENT_SECONDS) {
      recapOnStartFor.current = streamId;
      return;
    }
    if (!recap) return;
    recapOnStartFor.current = streamId;
    openRecap("film");
  }, [openRecapOnStart, playingStreamId, streamId, playedOnStart, state, adPlaying, casting, recapShownSlides, recap, openRecap]);

  // The Recap button: when it shows, for which recap, and how (see recap-offer.ts).
  const [loadedAt] = useState(() => Date.now());
  const skipShown = showSkip && !!activeSignal && skipButtonFor(activeSignal.type, config.skipButtonTypes);
  const offer = recapOffer({
    position: currentTime,
    hasRecap: !!recap,
    slidesSoFar: recap ? slidesUpTo(recap.slides, currentTime).length : 0,
    hasSeasonRecap: !!season,
    finished: ended || nearEnd || !!endPhase,
    blocked: !resolved.controls || state !== "ready" || adPlaying || casting || overlayShown || !!recapShownSlides,
    skipShowing: skipShown,
    resumed: playingStreamId === streamId && (startTime ?? 0) > 0,
    resumedAfterBreak: playingStreamId === streamId && (startTime ?? 0) > 0 && isLongBreak(lastWatchedAt, loadedAt),
    playedSinceStart: playbackStart?.streamId === playingStreamId ? Math.max(0, currentTime - playbackStart.position) : null,
  });
  const offerLabels = recapLabels(recap?.language ?? preferredSubtitleLanguage ?? preferredAudioLanguage);
  const offerLabel = offer?.recap === "season" ? offerLabels.previously : offer?.prominent ? offerLabels.catchUp : offerLabels.recap;

  // Apply theme as CSS custom properties
  const { theme } = config;
  const recapFrame = openedRecap?.episodes ? episodeFrame : recapVideo.frame;
  const cssVars = {
    ...(cornerSize && { "--eyz-corner-width": `${cornerSize.width}px`, "--eyz-corner-height": `${cornerSize.height}px` }),
    ...(recapFrame && {
      "--eyz-recap-video-left": `${recapFrame.left}px`,
      "--eyz-recap-video-top": `${recapFrame.top}px`,
      "--eyz-recap-video-width": `${recapFrame.width}px`,
      "--eyz-recap-video-height": `${recapFrame.height}px`,
    }),
    "--eyz-accent": theme.accentColor,
    "--eyz-accent-hover": adjustAccent(theme.accentColor),
    "--eyz-bg": theme.backgroundColor,
    "--eyz-bar": theme.controlsBarColor,
    "--eyz-text": theme.textColor,
    "--eyz-border-radius": theme.borderRadius,
    "--eyz-controls-scale": String(controlsScale(controlsScaleProp ?? theme.controlsScale)),
    "--eyz-sub-scale": String(subtitleScale(subtitleSize)),
  } as React.CSSProperties;

  // The control panel is on screen: subtitles, skip buttons and overlays keep clear of it.
  const barShown = resolved.controls && shaka.state !== "error" && !shaka.adPlaying && !recapShownSlides;
  const displayTitle = picked?.from === streamId ? picked.title : title;
  // Paused mid-film: the picture dims behind a large play button.
  const pausedMidway = controlsActive && !playing && currentTime > 0 && !episodesOpen;

  if (configLoading) {
    return (
      <div
        className={`eyz-player${fill ? " eyz-player--fill" : ""}`}
        style={cssVars}
        ref={containerRef}
      >
        <div className="eyz-overlay">
          <div className="eyz-spinner" aria-label="Loading configuration" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`eyz-player${fill ? " eyz-player--fill" : ""}${hiding ? " eyz-player--hide-controls" : ""}${shrunk ? " eyz-player--credits-shrunk" : ""}${openedRecap && recapVideo.frame ? " eyz-player--recap-video" : ""}${openedRecap && recapVideo.frame && recapVideo.showing ? " eyz-player--recap-video-showing" : ""}${middleHidden ? " eyz-player--middle-hidden" : ""}${barShown && !hiding ? " eyz-player--bar" : ""}${seekButtonsOn && !short ? " eyz-player--middle-transport" : ""}${menuOpen ? " eyz-player--menu-open" : ""}`}
      style={cssVars}
      ref={containerRef}
      onMouseMove={onPointerActivity}
      onTouchStart={onPointerActivity}
      onFocus={resetHideTimer}
      onKeyDown={onKeyDown}
      tabIndex={resolved.controls ? 0 : undefined}
    >
      <video
        ref={shaka.videoRef}
        className="eyz-video"
        playsInline
        muted={config.features.muted}
        onClick={shrunk ? dismissMoment : undefined}
        title={shrunk ? endScreenBackLabel : undefined}
      />
      {openedRecap?.episodes && (
        <video
          ref={episodeVideoRef}
          className={`eyz-recap-episode-video${episodeFrame ? " eyz-recap-episode-video--placed" : ""}${episodeFrame && episodeShowing ? " eyz-recap-episode-video--showing" : ""}`}
          playsInline
          muted
          aria-hidden="true"
        />
      )}
      {controlsActive && (
        <div
          className="eyz-click-layer"
          onClick={togglePlay}
          onDoubleClick={() => void toggleFullscreen(containerRef.current)}
        />
      )}
      <div ref={shaka.adContainerRef} className="eyz-ad-container" />
      {casting && (
        <div className="eyz-casting" role="status">
          <Icon name="castConnected" size={48} />
          <span>{cast.deviceName ? `Playing on ${cast.deviceName}` : "Playing on your TV"}</span>
        </div>
      )}
      {shaka.activeCueLines.length > 0 && !shaka.adPlaying && !shrunk && !casting && !recapShownSlides && (
        <div className="eyz-text-layer" aria-live="off">
          <div className="eyz-cue">
            {shaka.activeCueLines.map((line, i) => (
              <span key={i} className="eyz-cue-line">
                {line}
              </span>
            ))}
          </div>
        </div>
      )}
      {showSkip && activeSignal && skipButtonFor(activeSignal.type, config.skipButtonTypes) && (
        <button type="button" key={activeSignal.id} className="eyz-skip-signal" onClick={skipSignal}>
          {skipSignalLabel(activeSignal.type)}
        </button>
      )}
      {shaka.autoplayMuted && shaka.muted && !shaka.adPlaying && !casting && (
        <button type="button" className="eyz-unmute" onClick={() => shaka.setMuted(false)}>
          <Icon name="volumeOff" size={20} />
          {unmuteLabel()}
        </button>
      )}
      {overlayShown && <div className="eyz-signal-overlay">{overlay}</div>}
      {endPhase && endScreen && (
        <div className="eyz-signal-overlay eyz-signal-overlay--end-screen">
          <EndScreen
            // Per stream, not per moment: the countdown carries on when the credits run into the end of the film.
            key={playingStreamId}
            options={endScreen}
            settings={endSettings}
            phase={endPhase}
            counting={playing || ended}
            onSelect={selectEndItem}
            onDismiss={dismissMoment}
          />
        </div>
      )}
      {shaka.adCountdown !== null && !shaka.adPlaying && (
        <div className="eyz-ad-countdown" role="status" aria-live="polite">
          {adCountdownLabel(shaka.adCountdown)}
        </div>
      )}
      {flash && controlsActive && (
        <div key={flash.key} className={`eyz-flash${flash.side ? ` eyz-flash--${flash.side}` : ""}`} aria-hidden="true">
          <div className="eyz-flash-icon">
            {flash.icon === "replay" || flash.icon === "forward" ? <SeekIcon direction={flash.icon} size={36} /> : <Icon name={flash.icon} size={36} />}
          </div>
          {flash.text && <div className="eyz-flash-text">{flash.text}</div>}
        </div>
      )}
      {pausedMidway && !casting && <div className="eyz-pause-scrim" aria-hidden="true" />}
      {controlsActive && !playing && currentTime === 0 ? (
        <button type="button" className="eyz-big-play" onClick={togglePlay} aria-label="Play">
          <Icon name="play" size={44} />
        </button>
      ) : (
        <>
          {controlsActive && seekButtonsOn && (
            <SeekButtons
              seconds={steps.buttons}
              playing={playing}
              onBack={() => { resetHideTimer(); stepBy(-steps.buttons, false); }}
              onForward={() => { resetHideTimer(); stepBy(steps.buttons, false); }}
              onTogglePlay={() => { resetHideTimer(); if (playing) pause(); else play(); }}
            />
          )}
        </>
      )}
      <PlayerOverlay state={overlayState} errorMsg={shaka.errorMsg} />
      {offer?.button && (
        <button
          type="button"
          className={`eyz-recap-offer${offer.prominent ? " eyz-recap-offer--prominent" : ""}`}
          onClick={() => openRecap(offer.recap)}
          title={offerLabels.openRecap}
        >
          <Icon name="recap" size={18} />
          <span>{offerLabel}</span>
        </button>
      )}
      {episodesOpen && neighbours.current && !recapShownSlides && !endPhase && (
        <EpisodesPanel
          episodes={seriesEpisodes}
          current={neighbours.current}
          seriesTitle={seriesTitle}
          language={episodesLanguage}
          onSelect={(episode) => playEpisode(episode, "panel")}
          onClose={() => setEpisodesOpen(false)}
        />
      )}
      {openedRecap && (
        <RecapSlideshow
          key={playingStreamId}
          recap={openedRecap.recap}
          slides={openedRecap.slides}
          onClose={() => void closeRecap()}
          video={openedRecap.video ? (openedRecap.episodes ? episodeControl : recapVideo.control) : undefined}
        />
      )}
      {onBack && !barShown && !recapShownSlides && (
        // No control bar (an ad, an error): the way out stays.
        <div className="eyz-topbar eyz-topbar--back-only">
          <BackButton label={backLabel} onBack={onBack} />
        </div>
      )}
      {barShown && (
        <ControlBar
          playing={playing}
          currentTime={bar.currentTime}
          duration={bar.duration}
          buffered={bar.buffered}
          volume={volume}
          muted={muted}
          tracks={shaka.tracks}
          activeTrack={shaka.activeTrack}
          textTracks={media.textTracks}
          activeTextTrack={media.activeTextTrack}
          captionsVisible={casting ? cast.activeTextTrack !== null : shaka.captionsVisible}
          audioOptions={media.audioOptions}
          activeAudio={media.activeAudio}
          features={config.features}
          cast={{ available: cast.available, casting, deviceName: cast.deviceName, onToggle: cast.toggle }}
          videoRef={shaka.videoRef}
          containerRef={containerRef}
          onPlay={play}
          onPause={pause}
          onSeek={seekOnBar}
          onVolume={setVolume}
          onMute={setMuted}
          onSelectTrack={shaka.selectTrack}
          onSelectTextTrack={media.selectTextTrack}
          onCaptionsOff={media.disableCaptions}
          onSelectAudio={media.selectAudio}
          onToggleCaptions={toggleCaptions}
          onMenuOpenChange={setMenuOpen}
          getThumbnail={hasThumbnails ? thumbnailOnBar : undefined}
          recap={offer ? { label: offer.recap === "season" ? offerLabels.previously : offerLabels.openRecap, onOpen: () => openRecap(offer.recap) } : undefined}
          nextEpisode={
            neighbours.next
              ? {
                  label: episodeTexts.nextEpisode,
                  badge: episodeBadge(neighbours.next),
                  title: episodeDisplayTitle(neighbours.next, episodeTexts),
                  image: neighbours.next.image,
                  description: neighbours.next.description,
                  onPlay: () => neighbours.next && playEpisode(neighbours.next, "next"),
                }
              : undefined
          }
          episodes={neighbours.current && seriesEpisodes.length > 1 ? { label: episodeTexts.episodes, onOpen: () => setEpisodesOpen(true) } : undefined}
          onScrub={setScrubbing}
          title={displayTitle}
          back={onBack ? { label: backLabel, onBack } : undefined}
          subtitleSize={subtitleSize}
          onSubtitleSize={pickSubtitleSize}
          seek={
            seekButtonsOn
              ? {
                  seconds: steps.buttons,
                  onBack: () => { resetHideTimer(); stepBy(-steps.buttons, false); },
                  onForward: () => { resetHideTimer(); stepBy(steps.buttons, false); },
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

const endScreenBackLabel = endScreenLabels().backToCredits;

/** Below this height (px) the middle buttons would cover the top buttons or the panel. */
const SHORT_PLAYER_HEIGHT = 340;

/** Lighten an accent hex color slightly for hover state */
function adjustAccent(hex: string): string {
  try {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 0xff) + 40);
    const g = Math.min(255, ((n >> 8) & 0xff) + 40);
    const b = Math.min(255, (n & 0xff) + 40);
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  } catch {
    return hex;
  }
}
