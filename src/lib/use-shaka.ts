import { useCallback, useEffect, useRef, useState } from "react";
import { loadShaka } from "./shaka-loader";
import { startPlayback } from "./autoplay";
import { configureDrm } from "./drm";
import { manifestFormatFor, probeKeySystems, startTimeFragment, streamManifestUrl } from "./manifest";
import { getDeviceId } from "./device";
import { ACCESS_ENDED_MESSAGE, LICENSE_EXPIRED_CODE, licenceRefused, LicenseRenewal } from "./license-renewal";
import { AUTHORIZATION_REFRESH_MS, type ViewerAuthorization } from "./viewer-authorization";
import {
  closePlaybackSession,
  heartbeatPlaybackSession,
  limitMessage,
  openPlaybackSession,
  PlaybackLimitException,
  type PlaybackLimitCode,
  type PlaybackLimitError,
} from "./playback-session";
import { recapSegmentRequests, type SegmentRequest } from "./recap-preload";
import { SHAKA_AD_EVENTS, type ShakaAd, type ShakaAdManager, type ShakaError, type ShakaPlayerApi, type ShakaThumbnail, type ShakaTrack, type ShakaTextTrack } from "./shaka-types";
import { adBitrateKbps, audioPreference, bitrateRestrictions, matchesLanguage, startupAbr } from "./playback-preferences";
import { audioOptionsFrom, shakaAudioTrackFor, type AudioOption, forcedTextTrackFor } from "./media-tracks";
import { buildAccessToken } from "./drm";
import { loadIma } from "./ima-loader";
import { AdBreakSchedule } from "./ad-breaks";
import { highlightStep } from "./highlight";
import { SignalSchedule, type SignalRegionLike, type StreamSignal } from "./stream-signals";
import { withTargeting } from "./ad-tag";
import { CuePointSchedule, countdownLength, countdownSeconds, type CuePointLike } from "./ad-countdown";
import { LICENSE_CODES, LicenseSession, licenseMessage, PlayerLicenseException, type PlayerLicenseCode, type PlayerLicenseError } from "./license";
import { AnalyticsCollector } from "./analytics/collector";
import { BeatTransport } from "./analytics/transport";
import { UsageReporter } from "./usage-reporter";
import { seekTarget } from "./seek-steps";
import { PLAYER_NAME, playbackErrorDetail, playbackErrorReport } from "./error-message";

export type ShakaState = "idle" | "loading" | "ready" | "error";

export type UseShakaOptions = {
  streamId: string;
  /** Hold off loading, e.g. while the remote config loads (the <video> is not rendered yet). */
  deferLoad?: boolean;
  isProtected: boolean;
  drmAuthorizationKey?: string;
  /** The viewer's current authorization, for every request; `drmAuthorizationKey` is what it starts as. */
  authorization: ViewerAuthorization;
  drmParameters?: Record<string, unknown>;
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
  /** Shown in the viewer's device list, e.g. "Living room". Defaults to the browser's description. */
  deviceName?: string;
  /** The organisation's player key: checked for this site before playing, and needed for analytics. */
  playerKey?: string;
  /** The remote config id, sent with the licence check. */
  configId?: string;
  /** Send playback quality analytics (only with a player key whose analytics are on). Default true. */
  analytics?: boolean;
  /** Add CMCD data (with the analytics impression id) to manifest and segment requests. Default false. */
  cmcd?: boolean;
  /**
   * The offer (film or episode) this stream plays. With a storefront viewer (`drmAuthorizationKey` and
   * `drmParameters.storefront_id`), the seconds watched are reported for licensor royalties.
   */
  offerId?: string;
  /**
   * A VAST/VMAP ad tag to play through Google IMA (client-side). Only pass it when the config's `features.ads` is on.
   * Ads that cannot load (blocked, empty, timed out) are skipped and the content plays.
   */
  adTagUrl?: string;
  /** Count down the last 5 s before a mid-roll ("Ad in 5"): the config's `features.adCountdown`. Default on. */
  adCountdown?: boolean;
  /** How many seconds the countdown shows: the config's `ads.countdownSeconds` (1–30). Default 5. */
  adCountdownSeconds?: number;
  /** The player key check refused this site or key. */
  onLicenseError?: (error: PlayerLicenseError) => void;
  /** Playback entered an intro, recap or credits signal (or left one: null). */
  onSignal?: (signal: StreamSignal | null) => void;
  onReady?: () => void;
  onError?: (msg: string) => void;
  /** A plan's stream or device limit was reached, or the viewer was signed out on this device. */
  onLimitReached?: (limit: PlaybackLimitError) => void;
  /** Audio language to start in when the stream has it (BCP 47, e.g. "de"). Read when a stream loads. */
  preferredAudioLanguage?: string;
  /** Subtitles to show from the start when the stream has them in this language. Read when a stream loads. */
  preferredSubtitleLanguage?: string;
  /** Highest bitrate (bits per second, video and audio together) the player picks. Read when a stream loads. */
  maxBitrate?: number;
  /** The bitrate (bits per second) the player assumes before it has measured the network, so it starts there. Read when a stream loads. */
  startBitrate?: number;
  /** A WebVTT thumbnails track (sprites with #xywh) for the seek bar preview. Read when a stream loads. */
  thumbnailsUrl?: string;
  /** Where the stream starts, in seconds. Read when a stream loads. */
  startTime?: number;
  /**
   * Play only the stream's highlight (`playback: "highlight"`): start at it, and at its end pause, or start it again
   * with `loop`. A stream without a highlight plays as usual. Read when a stream loads.
   */
  highlightOnly?: boolean;
  /** With `highlightOnly` and a highlight: start muted. Read when a stream loads. */
  highlightMuted?: boolean;
  /** With `highlightOnly`: the highlight played to its end and playback paused there (not with `loop`). */
  onHighlightEnd?: () => void;
  /** About four times a second while playing, and after a seek. */
  onTimeUpdate?: (time: number, duration: number) => void;
  onPause?: (time: number) => void;
  /** A seek finished at `time` (from the seek bar, a skip button or the app). */
  onSeeked?: (time: number) => void;
  /** The stream played to its end. */
  onEnded?: () => void;
};

export type UseShakaReturn = {
  /** The DRM licence ran out and the stream is loading again where it was (`state` stays "ready"). */
  renewing: boolean;
  /**
   * Holds the content's reporting while the player uses the video for something that is not watching (the recap
   * playing moments of the film): no time updates, pauses, seeks or signals reach the app or the watch progress, the
   * time counts nowhere in analytics and royalties, and no ad break starts. Releasing it takes the video's state as it
   * is then.
   */
  hold: (on: boolean) => void;
  /** Keeps adaptive quality at or below this picture height; null lifts it. */
  capHeight: (maxHeight: number | null) => void;
  /** The segment requests that will play the first seconds from `time` with the recap's quality cap (recap-preload.ts). */
  segmentsAt: (time: number) => Promise<SegmentRequest[]>;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** The element IMA draws ads and their UI in: placed over the video, below the player's own overlays. */
  adContainerRef: React.RefObject<HTMLDivElement | null>;
  /** A linear ad is playing: the content is paused and its controls should be hidden. */
  adPlaying: boolean;
  /** Seconds (the countdown's length … 1) until a mid-roll starts, while the notice should show; otherwise null. */
  adCountdown: number | null;
  state: ShakaState;
  errorMsg: string | null;
  /** Set when playback was refused or stopped by a stream or device limit. */
  limitError: PlaybackLimitError | null;
  /** Set when the player key check refused this site or key. */
  licenseError: PlayerLicenseError | null;
  playing: boolean;
  currentTime: number;
  duration: number;
  buffered: number;
  volume: number;
  muted: boolean;
  /** Autoplay was refused with sound and started muted instead; false again once the viewer turns the sound on. */
  autoplayMuted: boolean;
  tracks: ShakaTrack[];
  activeTrack: ShakaTrack | null;
  textTracks: ShakaTextTrack[];
  activeTextTrack: ShakaTextTrack | null;
  captionsVisible: boolean;
  /** The film's audio languages (one per language and label). */
  audioOptions: AudioOption[];
  activeAudio: AudioOption | null;
  /**
   * The DRM `access-token` header this browser plays with now (device, playback session, player token), for a Cast
   * receiver to ask for the licence as this viewer. Null for a clear stream or before the stream loads.
   */
  castAccessToken: () => string | null;
  /** The stream id whose load finished (null while one loads): a Cast receiver gets the stream only then. */
  loadedStreamId: string | null;
  /** Text lines of the currently active subtitle cues, for custom rendering. */
  activeCueLines: string[];
  /** The intro, recap or credits signal playback is in, if any. */
  activeSignal: StreamSignal | null;
  /** Jumps to the end of the active signal. */
  skipSignal: () => void;
  /** The film played to its end (until it plays or seeks again). */
  ended: boolean;
  /** The stream marks its closing credits (a closing credits signal). */
  hasClosingCredits: boolean;
  /** The stream's highlight (its most catchy part), or null when it marks none. */
  highlight: StreamSignal | null;
  play: () => void;
  pause: () => void;
  seek: (seconds: number) => void;
  /**
   * Seeks `delta` seconds from where playback is, or from where the seek before it is still heading, so quick presses
   * add up. Returns where it lands, or null when it can't seek (no video, or an ad plays).
   */
  seekBy: (delta: number) => number | null;
  setVolume: (v: number) => void;
  setMuted: (m: boolean) => void;
  selectTrack: (track: ShakaTrack) => void;
  selectTextTrack: (track: ShakaTextTrack) => void;
  disableCaptions: () => void;
  toggleCaptions: () => void;
  selectAudio: (option: AudioOption) => void;
  /** The film's audio options and the one playing, read from the player now (not from the last render). */
  currentAudio: () => { options: AudioOption[]; active: AudioOption | null };
  /** The seek bar preview at `time`, or null when the stream has no thumbnails track. */
  getThumbnail: (time: number) => Promise<ShakaThumbnail | null>;
  hasThumbnails: boolean;
};

export function useShaka(options: UseShakaOptions): UseShakaReturn {
  const { streamId, deferLoad = false, highlightOnly: highlightOnlyOption = false, isProtected, drmAuthorizationKey, authorization, drmParameters, deviceName, autoPlay, muted: initMuted, loop, onReady, onError, onLimitReached, playerKey, configId, analytics = true, cmcd = false, offerId, adTagUrl, adCountdown: adCountdownOn = true, adCountdownSeconds, onLicenseError, onSignal, onTimeUpdate: onTimeUpdateCb, onPause: onPauseCb, onSeeked: onSeekedCb, onEnded: onEndedCb } = options;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const adContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<ShakaPlayerApi | null>(null);
  // The previous player's teardown: a new stream on the same <video> waits for it, or the two players overlap and the
  // new load never starts.
  const destroyingRef = useRef<Promise<unknown> | null>(null);
  const [adPlaying, setAdPlaying] = useState(false);
  // Read by play/seek and the autoplay kick, which must not touch the content while an ad plays over it.
  const adPlayingRef = useRef(false);
  // Where the last seek is heading until the video gets there: `currentTime` can lag behind while a seek runs, so a
  // second quick ← or → would otherwise start from the old position again.
  const pendingSeekRef = useRef<number | null>(null);
  const heldRef = useRef(false);
  // Set by the load effect, which owns the analytics and the signal state the hold pauses and picks up again.
  const holdHandlerRef = useRef<((on: boolean) => void) | null>(null);
  const [adCountdown, setAdCountdown] = useState<number | null>(null);
  // Read while playing, so switching it doesn't reload the stream.
  const adCountdownOnRef = useRef(adCountdownOn);
  const adCountdownLengthRef = useRef(countdownLength(adCountdownSeconds));
  useEffect(() => {
    adCountdownOnRef.current = adCountdownOn;
    adCountdownLengthRef.current = countdownLength(adCountdownSeconds);
  }, [adCountdownOn, adCountdownSeconds]);

  const [state, setState] = useState<ShakaState>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [limitError, setLimitError] = useState<PlaybackLimitError | null>(null);
  const [licenseError, setLicenseError] = useState<PlayerLicenseError | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMutedState] = useState(initMuted ?? false);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [tracks, setTracks] = useState<ShakaTrack[]>([]);
  const [activeTrack, setActiveTrack] = useState<ShakaTrack | null>(null);
  const [textTracks, setTextTracks] = useState<ShakaTextTrack[]>([]);
  const [activeTextTrack, setActiveTextTrack] = useState<ShakaTextTrack | null>(null);
  const [captionsVisible, setCaptionsVisible] = useState(false);
  const [audioOptions, setAudioOptions] = useState<AudioOption[]>([]);
  const [activeAudio, setActiveAudio] = useState<AudioOption | null>(null);
  // Builds the licence header the way the request filter does, for the Cast receiver.
  const accessTokenRef = useRef<(() => string) | null>(null);
  const [loadedStreamId, setLoadedStreamId] = useState<string | null>(null);
  const [renewing, setRenewing] = useState(false);
  // While the stream loads again for a new licence: where it goes on, and whether it plays. The controls change these.
  const renewalRef = useRef<{ position: number; resume: boolean } | null>(null);
  const [activeCueLines, setActiveCueLines] = useState<string[]>([]);
  const [activeSignal, setActiveSignal] = useState<StreamSignal | null>(null);
  const [ended, setEnded] = useState(false);
  const [hasClosingCredits, setHasClosingCredits] = useState(false);
  const [highlight, setHighlight] = useState<StreamSignal | null>(null);
  const thumbnailsTrackRef = useRef<number | null>(null);
  const [hasThumbnails, setHasThumbnails] = useState(false);
  // Compared on each time update, so the state (and onSignal) only changes when playback enters or leaves a signal.
  const activeSignalRef = useRef<StreamSignal | null>(null);

  // Cues are rendered by the player UI (not the browser's native cue box),
  // so keep the native tracks "hidden": cues stay parsed and cuechange keeps
  // firing, but nothing paints over our layout. Shaka may flip a track back
  // to "showing" when selection changes, so this runs from several places.
  const cueTrackRef = useRef<TextTrack | null>(null);

  const readActiveCues = useCallback(() => {
    const track = cueTrackRef.current;
    if (!track || !track.activeCues) {
      setActiveCueLines([]);
      return;
    }
    const lines: string[] = [];
    for (const cue of Array.from(track.activeCues)) {
      // Strip WebVTT markup (<i>, <c.class>, …) — we render plain text.
      const text = (cue as VTTCue).text?.replace(/<[^>]+>/g, "");
      if (text) lines.push(...text.split("\n"));
    }
    setActiveCueLines(lines);
  }, []);

  const unbindCueTrack = useCallback(() => {
    const prev = cueTrackRef.current;
    if (prev) prev.removeEventListener("cuechange", readActiveCues);
    cueTrackRef.current = null;
    setActiveCueLines([]);
  }, [readActiveCues]);

  const bindCueTrack = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const tracks = Array.from(video.textTracks);
    const track =
      tracks.find((t) => t.mode === "showing") ??
      tracks.find((t) => t.mode === "hidden") ??
      null;
    for (const t of tracks) {
      if (t.mode === "showing") t.mode = "hidden";
    }
    if (track === cueTrackRef.current) {
      readActiveCues();
      return;
    }
    unbindCueTrack();
    if (!track) return;
    cueTrackRef.current = track;
    track.addEventListener("cuechange", readActiveCues);
    readActiveCues();
  }, [readActiveCues, unbindCueTrack]);

  // Held in refs so callers can pass inline handlers without re-running setup.
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const onLimitReachedRef = useRef(onLimitReached);
  const onLicenseErrorRef = useRef(onLicenseError);
  const onSignalRef = useRef(onSignal);
  const configIdRef = useRef(configId);
  const onTimeUpdateRef = useRef(onTimeUpdateCb);
  const onPauseRef = useRef(onPauseCb);
  const onSeekedRef = useRef(onSeekedCb);
  const onEndedRef = useRef(onEndedCb);
  // What the next load starts with (start time, languages, bitrate, thumbnails).
  const loadPrefsRef = useRef(options);
  useEffect(() => {
    onTimeUpdateRef.current = onTimeUpdateCb;
    onPauseRef.current = onPauseCb;
    onSeekedRef.current = onSeekedCb;
    onEndedRef.current = onEndedCb;
    loadPrefsRef.current = options;
  });
  useEffect(() => {
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
    onLimitReachedRef.current = onLimitReached;
    onLicenseErrorRef.current = onLicenseError;
    onSignalRef.current = onSignal;
    configIdRef.current = configId;
  });

  const fail = useCallback((msg: string) => {
    setState("error");
    setErrorMsg(msg);
    onErrorRef.current?.(msg);
  }, []);

  const failLimit = useCallback((limit: PlaybackLimitError) => {
    setLimitError(limit);
    onLimitReachedRef.current?.(limit);
    setState("error");
    setErrorMsg(limitMessage(limit.code));
    onErrorRef.current?.(limitMessage(limit.code));
  }, []);

  const failLicense = useCallback((license: PlayerLicenseError) => {
    setLicenseError(license);
    onLicenseErrorRef.current?.(license);
    setState("error");
    setErrorMsg(license.message);
    onErrorRef.current?.(license.message);
  }, []);

  const refreshTracks = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    const vt = p.getVariantTracks();
    setTracks(vt);
    setActiveTrack(vt.find((t) => t.active) ?? null);
    // Forced tracks are not offered: one playing means subtitles are off.
    const tt = p.getTextTracks().filter((t) => !t.forced);
    setTextTracks(tt);
    // In Shaka 5 there is no separate visibility flag on Player: text is
    // visible exactly when a track is selected (active).
    const active = tt.find((t) => t.active) ?? null;
    setActiveTextTrack(active);
    setCaptionsVisible(active != null);
    const audio = audioOptionsFrom(p.getAudioTracks?.() ?? []);
    setAudioOptions(audio.options);
    setActiveAudio(audio.active);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || deferLoad) return;

    let cancelled = false;
    setLimitError(null);
    setLicenseError(null);
    adPlayingRef.current = false;
    setAdPlaying(false);
    setAdCountdown(null);
    activeSignalRef.current = null;
    setActiveSignal(null);
    setEnded(false);
    setHasClosingCredits(false);
    setHighlight(null);
    thumbnailsTrackRef.current = null;
    setHasThumbnails(false);
    setRenewing(false);
    // The DRM licence runs out after a few hours, also while paused; then the stream loads again where it was.
    const renewal = new LicenseRenewal();
    let renewLicence: () => void = () => {};
    // Fails the renewal under way, for an error Shaka reports outside its load.
    let failRenewal: ((error: unknown) => void) | null = null;
    // Read once per load, so changing them doesn't restart what plays.
    const prefs = loadPrefsRef.current;
    const startTime = prefs.startTime && prefs.startTime > 0 ? prefs.startTime : null;
    const highlightOnly = prefs.highlightOnly === true;

    // Client-side ads through Shaka's ad manager and IMA. The SDK starts loading now, alongside the licence and
    // manifest, so a pre-roll is usually ready by the time the content is.
    const imaReady = adTagUrl ? loadIma().catch(() => null) : null;
    let adManager: ShakaAdManager | null = null;
    // A storefront viewer's playback session says whether their plan plays ads (false: none at all) and how to
    // target them. Without a session, the player config decides.
    let planAds: boolean | null = null;
    let adTargeting: Record<string, string> = {};
    // No ads while only the highlight plays (a preview); a stream without one has them as usual.
    const adsOn = () => !!adTagUrl && planAds !== false && !(highlightOnly && signals.highlight());
    // A VMAP's mid-roll cue points (streams without markers), for the countdown before them.
    const cuePoints = new CuePointSchedule();
    const onCuePoints = (e: Event) => {
      cuePoints.set((e as Event & { cuepoints?: CuePointLike[] }).cuepoints ?? []);
    };
    // The ad breaks marked on the stream (SCTE-35 events in the MPD). With any, ads play only at them.
    const adBreaks = new AdBreakSchedule();
    // A mid-roll holds the content at its marker until the ad starts, or until it turns out there is none.
    let heldForBreak = false;
    let breakTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTime = 0;
    let seeking = false;
    const onAdStarted = (e: Event) => {
      if (cancelled) return;
      const ad = (e as Event & { ad?: ShakaAd }).ad ?? adManager?.getCurrentAd() ?? null;
      if (ad && !ad.isLinear()) return; // an overlay: the content keeps playing under it
      if (breakTimer) clearTimeout(breakTimer);
      breakTimer = null;
      adPlayingRef.current = true;
      setAdPlaying(true);
      setAdCountdown(null);
      collector?.beginAd();
    };
    const onAdStopped = () => {
      if (breakTimer) clearTimeout(breakTimer);
      breakTimer = null;
      if (cancelled || !adPlayingRef.current) return;
      adPlayingRef.current = false;
      setAdPlaying(false);
      collector?.endAd();
      if (heldForBreak) {
        heldForBreak = false;
        // Shaka resumes the content after an ad it played; after an empty or failed tag nothing does.
        if (video.paused && !video.ended) void video.play().catch(() => {});
      }
    };
    // With markers on the stream, the markers decide where ads go. A VMAP tag brings its own schedule (mid-rolls at
    // its own times, a post-roll); once the marker's break is over that schedule is dropped, so it never plays.
    let endingSchedule = false;
    const endTagSchedule = () => {
      if (!adBreaks.hasBreaks || endingSchedule) return;
      endingSchedule = true;
      // Not from inside IMA's own event dispatch.
      setTimeout(() => {
        endingSchedule = false;
        if (cancelled || adPlayingRef.current) return;
        try {
          adManager?.onAssetUnload();
        } catch {
          // Nothing left to release.
        }
      }, 0);
    };
    const onBreakOver = () => {
      onAdStopped();
      endTagSchedule();
    };
    const adListeners: Array<[string, (e: Event) => void]> = [
      [SHAKA_AD_EVENTS.STARTED, onAdStarted],
      [SHAKA_AD_EVENTS.STOPPED, onBreakOver],
      [SHAKA_AD_EVENTS.ALL_COMPLETED, onBreakOver],
      [SHAKA_AD_EVENTS.ERROR, onBreakOver],
      [SHAKA_AD_EVENTS.CUEPOINTS_CHANGED, onCuePoints],
    ];
    /** IMA and Shaka's ad manager, set up once per impression; null when ads cannot play here. */
    const adsReady = async (player: ShakaPlayerApi) => {
      if (!adsOn() || !imaReady) return null;
      const ima = await imaReady;
      if (cancelled || !ima) return null;
      if (adManager) return { ima, manager: adManager };
      const container = adContainerRef.current;
      const manager = player.getAdManager?.() ?? null;
      if (!container || !manager) return null;
      manager.setContainers(container, container);
      for (const [event, fn] of adListeners) manager.addEventListener(event, fn);
      adManager = manager;
      return { ima, manager };
    };
    const sendAdRequest = (ready: NonNullable<Awaited<ReturnType<typeof adsReady>>>, willAutoPlay: boolean) => {
      const request = new ready.ima.AdsRequest();
      request.adTagUrl = withTargeting(adTagUrl!, adTargeting);
      request.linearAdSlotWidth = video.clientWidth;
      request.linearAdSlotHeight = video.clientHeight;
      request.nonLinearAdSlotWidth = video.clientWidth;
      request.nonLinearAdSlotHeight = Math.round(video.clientHeight / 3);
      request.vastLoadTimeout = 5000;
      request.setAdWillAutoPlay(willAutoPlay);
      request.setAdWillPlayMuted(video.muted);
      // With startBitrate, ads start at the content's quality: IMA picks the ad file at or below it (EYF-1003).
      const adKbps = adBitrateKbps(prefs.startBitrate, prefs.maxBitrate);
      let rendering = null;
      if (adKbps !== null) {
        rendering = new ready.ima.AdsRenderingSettings();
        rendering.bitrate = adKbps;
      }
      ready.manager.requestClientSideAds(request, rendering);
    };
    /**
     * At load. Without ad markers on the stream, the tag decides (a VAST pre-roll, or a VMAP schedule). With markers,
     * only a marker at the start gives a pre-roll; the others are mid-rolls, requested when playback reaches them.
     */
    const requestAds = async (player: ShakaPlayerApi) => {
      if (adBreaks.hasBreaks && !adBreaks.takePreroll()) return;
      try {
        const ready = await adsReady(player);
        if (!ready || isRemotePlayback(video)) return;
        sendAdRequest(ready, !!autoPlay);
      } catch {
        // A broken tag or SDK: play the content without ads, no error for the viewer.
        onAdStopped();
      }
    };
    const playBreak = async (player: ShakaPlayerApi) => {
      try {
        const ready = await adsReady(player);
        if (!ready || cancelled || isRemotePlayback(video) || adPlayingRef.current) return;
        heldForBreak = true;
        adPlayingRef.current = true;
        setAdPlaying(true);
        collector?.beginAd();
        video.pause();
        // The content already played: start the ad as soon as it loads instead of waiting for a play event.
        player.configure({ ads: { skipPlayDetection: true } });
        // IMA gives up on a VAST after 5 s and reports it; this only guards against it never answering.
        breakTimer = setTimeout(onBreakOver, 12_000);
        sendAdRequest(ready, true);
      } catch {
        onAdStopped();
      }
    };
    // The intro, recap and credits marked on the stream (eyzflow signal events in the MPD).
    const signals = new SignalSchedule();
    const updateSignal = () => {
      if (cancelled) return;
      const next = signals.size ? signals.at(video.currentTime) : null;
      if (next?.id === activeSignalRef.current?.id) return;
      activeSignalRef.current = next;
      setActiveSignal(next);
      onSignalRef.current?.(next);
    };
    const onRegionAdded = (e: Event) => {
      const region = (e as CustomEvent<SignalRegionLike>).detail;
      if (!region) return;
      if (!adBreaks.addRegion(region) && signals.addRegion(region)) {
        if (signals.has("closing_credits")) setHasClosingCredits(true);
        const found = signals.highlight();
        if (found) {
          setHighlight(found);
          // During the load the start position can still move; after it, apply the highlight at once.
          if (loadDone) applyHighlight();
          else if (highlightOnly && highlightStep(found, startTime ?? 0) !== "play") playerRef.current?.updateStartTime?.(found.start);
        }
        updateSignal();
      }
    };
    // Only the highlight plays (`highlightOnly`): it starts at it (unless the start time is already inside it), muted
    // unless the app asked for sound, and counts no watched seconds, being a preview. Once per load, from the load or
    // from the region, whichever comes last. A stream without a highlight plays as usual.
    let loadDone = false;
    let highlightApplied = false;
    const applyHighlight = () => {
      const h = highlightOnly && !highlightApplied ? signals.highlight() : null;
      if (!h || cancelled) return;
      highlightApplied = true;
      // Before the media's metadata, the player still moves to its own start position: seek once it is there.
      const toStart = () => {
        if (!cancelled && highlightStep(h, video.currentTime) !== "play") video.currentTime = h.start;
      };
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA) toStart();
      else video.addEventListener("loadeddata", toStart, { once: true });
      if (loadPrefsRef.current.highlightMuted !== false) video.muted = true;
      usage?.stop();
      usage = null;
    };
    let highlightEnded = false;
    const reachHighlightEnd = (h: StreamSignal) => {
      if (loadPrefsRef.current.loop) {
        video.currentTime = h.start;
        void video.play().catch(() => {});
        return;
      }
      if (!video.paused) video.pause();
      if (highlightEnded) return;
      highlightEnded = true;
      loadPrefsRef.current.onHighlightEnd?.();
    };
    const keepInHighlight = () => {
      const h = highlightOnly && !adPlayingRef.current && !seeking ? signals.highlight() : null;
      if (!h) return;
      const step = highlightStep(h, video.currentTime);
      if (step === "toStart") video.currentTime = h.start;
      else if (step === "end" && !video.paused) reachHighlightEnd(h);
    };
    const checkAdBreak = () => {
      const now = video.currentTime;
      const previous = lastTime;
      lastTime = now;
      const player = playerRef.current;
      if (!adsOn() || seeking || adPlayingRef.current || video.paused || !player) return;
      cuePoints.pass(previous, now);
      if (adBreaks.due(previous, now)) void playBreak(player);
    };
    /** The notice before a mid-roll: markers on the stream, else a VMAP's cue points. Hidden while paused or seeking. */
    const updateCountdown = () => {
      if (cancelled) return;
      let left: number | null = null;
      if (adCountdownOnRef.current && adsOn() && !adPlayingRef.current && !seeking && !video.paused && !isRemotePlayback(video)) {
        left = countdownSeconds(
          video.currentTime,
          adBreaks.hasBreaks ? adBreaks.upcomingStarts() : cuePoints.upcoming(),
          adCountdownLengthRef.current,
        );
      }
      setAdCountdown(left);
    };
    const onSeeking = () => {
      if (renewal.renewing) return;
      seeking = true;
      // Nothing decodes at the new place without a licence.
      if (!cancelled && renewal.waiting) renewLicence();
      if (heldRef.current) return;
      if (!cancelled) setEnded(false);
      updateCountdown();
    };
    const onSeeked = () => {
      if (renewal.renewing) return;
      seeking = false;
      // A newer seek aborts the one before it, so `seeked` only comes once the last of a run of quick seeks arrived.
      pendingSeekRef.current = null;
      lastTime = video.currentTime;
      if (heldRef.current) return;
      updateSignal();
      if (!cancelled && !adPlayingRef.current) onSeekedRef.current?.(video.currentTime);
    };
    const endAds = () => {
      if (breakTimer) clearTimeout(breakTimer);
      breakTimer = null;
      if (adManager) for (const [event, fn] of adListeners) adManager.removeEventListener(event, fn);
      adManager = null;
    };

    // The player key check (this site may play) and the analytics of this impression, when the embedder gave a key.
    let license: LicenseSession | null = null;
    let collector: AnalyticsCollector | null = null;
    let transport: BeatTransport | null = null;
    // The seconds watched, for licensor royalties (storefront viewers, with an offer id).
    let usage: UsageReporter | null = null;
    const endAnalytics = () => {
      usage?.stop();
      usage = null;
      transport?.stop();
      transport = null;
      collector?.destroy();
      collector = null;
    };

    // The playback session that counts this stream against the plan's limits (storefront viewers only).
    let session: { target: Parameters<typeof closePlaybackSession>[0]; id: string } | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    const endSession = () => {
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = null;
      if (session) closePlaybackSession(session.target, session.id);
      session = null;
    };
    window.addEventListener("pagehide", endSession);

    // Keeps the viewer's authorization current for the requests that can't wait for it (watched seconds, watch
    // progress, a closing session): every minute, and as soon as the viewer is back at the page.
    const refreshAuthorization = () => void authorization.refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshAuthorization();
    };
    const authorizationTimer = drmAuthorizationKey ? setInterval(refreshAuthorization, AUTHORIZATION_REFRESH_MS) : null;
    if (drmAuthorizationKey) document.addEventListener("visibilitychange", onVisible);

    const onTimeUpdate = () => {
      if (cancelled || renewal.renewing) return;
      if (heldRef.current) {
        // Not played through: no ad marker between here and the next tick counts as passed.
        lastTime = video.currentTime;
        return;
      }
      setCurrentTime(video.currentTime);
      if (video.buffered.length > 0) {
        setBuffered(video.buffered.end(video.buffered.length - 1));
      }
      const cueTrack = cueTrackRef.current;
      if (cueTrack && cueTrack.mode === "showing") cueTrack.mode = "hidden";
      checkAdBreak();
      updateCountdown();
      updateSignal();
      keepInHighlight();
      if (!adPlayingRef.current) onTimeUpdateRef.current?.(video.currentTime, Number.isFinite(video.duration) ? video.duration : 0);
    };
    const onAddTrack = () => { if (!cancelled) bindCueTrack(); };
    const onDuration = () => {
      if (!cancelled && Number.isFinite(video.duration)) setDuration(video.duration);
    };
    const onPlay = () => {
      if (cancelled) return;
      if (renewal.renewing) {
        // Played by the browser's own controls (media keys, picture in picture) meanwhile.
        if (renewalRef.current) renewalRef.current.resume = true;
        return;
      }
      if (renewal.waiting) renewLicence();
      if (heldRef.current) return;
      // Play outside the highlight (at its end, say) starts it over.
      const h = highlightOnly ? signals.highlight() : null;
      if (h && highlightStep(h, video.currentTime) !== "play") video.currentTime = h.start;
      highlightEnded = false;
      setPlaying(true);
      setEnded(false);
      updateCountdown();
    };
    const onPause = () => {
      if (cancelled || heldRef.current || renewal.renewing) return;
      setPlaying(false);
      updateCountdown();
      // The content pauses under an ad, and at its end: neither is the viewer pausing.
      if (!adPlayingRef.current && !video.ended) onPauseRef.current?.(video.currentTime);
    };
    const onEnded = () => {
      if (cancelled || heldRef.current || renewal.renewing) return;
      // A highlight that runs to the film's end ends there.
      const h = highlightOnly && !adPlayingRef.current ? signals.highlight() : null;
      if (h) reachHighlightEnd(h);
      setEnded(true);
      if (!adPlayingRef.current) onEndedRef.current?.();
    };
    const onVolumeChange = () => {
      if (cancelled || heldRef.current) return;
      setVolumeState(video.volume);
      setMutedState(video.muted);
      if (!video.muted) setAutoplayMuted(false);
    };

    holdHandlerRef.current = (on) => {
      if (cancelled) return;
      if (on) {
        collector?.beginAd();
        setAdCountdown(null);
        return;
      }
      collector?.endAd();
      lastTime = video.currentTime;
      setCurrentTime(video.currentTime);
      setPlaying(!video.paused);
      setEnded(video.ended);
      setVolumeState(video.volume);
      setMutedState(video.muted);
      updateSignal();
      updateCountdown();
    };
    if (heldRef.current) holdHandlerRef.current(true);

    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("durationchange", onDuration);
    video.addEventListener("loadedmetadata", onDuration);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("volumechange", onVolumeChange);
    video.addEventListener("ended", onEnded);
    video.addEventListener("seeking", onSeeking);
    video.addEventListener("seeked", onSeeked);
    video.textTracks.addEventListener("addtrack", onAddTrack);

    void (async () => {
      setState("loading");
      setAutoplayMuted(false);

      let shaka;
      try {
        shaka = await loadShaka();
      } catch {
        if (!cancelled) fail(`${PLAYER_NAME} couldn't start.`);
        return;
      }
      if (cancelled) return;

      // Polyfills are installed once by loadShaka, before any player or DRM query (FairPlay multi-key on Safari).
      if (!shaka.Player.isBrowserSupported()) {
        if (!cancelled) fail("Playback not supported in this browser.");
        return;
      }

      await destroyingRef.current?.catch(() => {});
      if (cancelled) return;
      const player = new shaka.Player();
      await player.attach(video);
      if (cancelled) {
        void player.destroy();
        return;
      }
      playerRef.current = player;

      const restrictions = bitrateRestrictions(prefs.maxBitrate);
      if (restrictions) player.configure({ restrictions });
      const abr = startupAbr(prefs.startBitrate);
      if (abr) player.configure({ abr });
      const audio = audioPreference(prefs.preferredAudioLanguage);
      if (audio) player.configure({ preferredAudio: [audio] });

      player.addEventListener("error", (event: Event) => {
        if (cancelled) return;
        const detail = (event as CustomEvent<ShakaError>).detail;
        if (detail?.code === LICENSE_EXPIRED_CODE && loadDone) {
          const step = renewal.expire(!video.paused);
          if (step === "ignore") return;
          if (step !== "fail") {
            collector?.recordError({ code: LICENSE_EXPIRED_CODE, category: detail.category ?? null, message: "licence expired, renewing", fatal: false });
            if (step === "renew") renewLicence();
            return;
          }
        }
        if (failRenewal) {
          if (detail?.severity !== 1) failRenewal(detail);
          return;
        }
        // Nothing to go on with after an error.
        renewal.stop();
        collector?.recordError({ code: detail?.code ?? "UNKNOWN", category: detail?.category ?? null, message: playbackErrorDetail(detail) ?? detail?.message ?? null, fatal: detail?.severity !== 1 });
        const siteRefused = licenseCodeIn(detail);
        if (siteRefused) {
          endSession();
          failLicense({ code: siteRefused, message: licenseMessage(siteRefused) });
          return;
        }
        const refused = limitCodeIn(detail);
        if (refused) {
          endSession();
          failLimit({ code: refused, message: limitMessage(refused), details: {} });
          return;
        }
        fail(playbackErrorReport(detail));
      });

      player.addEventListener("trackschanged", () => { if (!cancelled) refreshTracks(); });
      player.addEventListener("adaptation", () => { if (!cancelled) refreshTracks(); });
      player.addEventListener("variantchanged", () => { if (!cancelled) refreshTracks(); });
      player.addEventListener("textchanged", () => { if (!cancelled) refreshTracks(); });
      // Shaka reports the manifest's events while loading it, before load() resolves.
      player.addEventListener("timelineregionadded", onRegionAdded);

      if (playerKey) {
        try {
          license = await LicenseSession.start({ key: playerKey, streamId, configId: configIdRef.current }, (refusal) => {
            // The key was switched off or the site removed while playing: stop when the organisation enforces.
            if (cancelled || license?.current.mode !== "enforce") return;
            renewal.stop();
            endSession();
            endAnalytics();
            void player.unload();
            failLicense(refusal);
          });
        } catch (e) {
          if (cancelled) return;
          if (e instanceof PlayerLicenseException) {
            failLicense(e.license);
            return;
          }
          // The check could not be reached: play without a token (the DRM check still applies) and without analytics.
        }
        if (cancelled) {
          license?.stop();
          return;
        }
        if (license && license.current.analytics.enabled && analytics) {
          collector = new AnalyticsCollector(video, player, { autoplay: !!autoPlay });
          const session = license;
          transport = new BeatTransport(collector, {
            getToken: () => session.token,
            streamId,
            intervalSeconds: session.current.analytics.heartbeatIntervalSeconds,
            isLive: () => player.isLive?.() ?? false,
            autoplay: !!autoPlay,
            drm: () => (isProtected ? drmName(player.drmInfo?.()?.keySystem) : "none"),
          });
          transport.start();
          if (cmcd) player.configure({ cmcd: { enabled: true, sessionId: transport.impressionId, contentId: streamId } });
        }
      }

      // A storefront viewer (signed in, with a storefront): the playback session counts this stream against the
      // plan's limits and says whether the plan plays ads. Opened for clear streams too, for the ads answer.
      const storefrontId = drmParameters?.storefront_id;
      const deviceId = drmAuthorizationKey ? getDeviceId() : null;
      const parameters: Record<string, unknown> = { ...drmParameters, device_id: deviceId };
      if (drmAuthorizationKey) {
        if (typeof storefrontId === "string" && storefrontId) {
          const target = {
            storefrontId,
            // Read at each request: the newest one.
            get authorization() {
              return authorization.current ?? drmAuthorizationKey;
            },
            deviceId: deviceId!,
          };
          try {
            const opened = await openPlaybackSession({ ...target, streamId, deviceName });
            if (cancelled) {
              if (opened.id) closePlaybackSession(target, opened.id);
              return;
            }
            planAds = opened.ads;
            adTargeting = opened.adTargeting;
            if (opened.id) {
              const current = { target, id: opened.id };
              session = current;
              parameters.playback_session_id = opened.id;
              heartbeat = setInterval(() => {
                void (async () => {
                  // With a token that ran out the API would answer as if the session had ended: when the app can't
                  // give the current one (offline after a sleep, say), leave this beat out.
                  if (!(await authorization.refresh())) return true;
                  if (cancelled || session !== current) return true;
                  return heartbeatPlaybackSession(current.target, current.id).catch(() => true);
                })().then((alive) => {
                  if (alive || cancelled || session !== current) return;
                  renewal.stop();
                  session = null;
                  endSession();
                  void player.unload();
                  failLimit({ code: "PLAYBACK_SESSION_ENDED", message: limitMessage("PLAYBACK_SESSION_ENDED"), details: {} });
                });
              }, opened.heartbeatIntervalSeconds * 1000);
            }
          } catch (e) {
            if (cancelled) return;
            if (e instanceof PlaybackLimitException) {
              failLimit(e.limit);
              return;
            }
            // Any other failure leaves the limits to the licence request, which counts this stream itself; ads follow
            // the player config.
          }
          if (offerId) {
            // The same played time as the analytics (ads, pauses, seeks and stalls left out), with or without them on.
            const meter = (collector ??= new AnalyticsCollector(video, player, { autoplay: !!autoPlay }));
            usage = new UsageReporter({
              playedMs: () => meter.metrics().played_ms,
              target: {
                storefrontId,
                get authorization() {
                  return authorization.current ?? drmAuthorizationKey;
                },
                offerId,
                catalogueId: typeof drmParameters?.catalogue_id === "string" ? drmParameters.catalogue_id : null,
              },
              media: video,
            });
            usage.start();
          }
        }
        if (isProtected) {
          const licenceParameters = () => (license ? { ...parameters, player_token: license.token } : parameters);
          const newest = () => authorization.current ?? drmAuthorizationKey;
          configureDrm(player, shaka, streamId, () => authorization.refresh().then(newest), licenceParameters);
          accessTokenRef.current = () => buildAccessToken(newest(), licenceParameters());
        }
      }

      try {
        // Safari's only DRM is FairPlay, whose key only the HLS playlists carry.
        const format = isProtected ? manifestFormatFor(true, await probeKeySystems()) : "dash";
        if (cancelled) return;
        // Through MediaSource, Safari builds the FairPlay request from the segment's key info, without the skd:// asset id
        // the licence server (Axinom) needs, and it answers 400. Safari's own HLS playback asks with the playlist's
        // skd:// URI, as the Bitmovin setup did.
        if (format === "hls") player.configure({ streaming: { useNativeHlsForFairPlay: true } });
        // Safari's HLS froze when sent to the resume point after the FairPlay keys arrived; it opens there itself
        // when the address names the start time.
        const nativeFairPlay = format === "hls";
        const loadAt = (time: number | null) =>
          player.load(streamManifestUrl(streamId, format) + (nativeFairPlay ? startTimeFragment(time) : ""), nativeFairPlay ? undefined : time);
        // A missing or broken thumbnails track only leaves the seek bar without previews.
        const addThumbnails = () => {
          if (!prefs.thumbnailsUrl || !player.addThumbnailsTrack) return;
          player
            .addThumbnailsTrack(prefs.thumbnailsUrl, "text/vtt")
            .then((track) => {
              if (cancelled) return;
              thumbnailsTrackRef.current = track.id;
              setHasThumbnails(true);
            })
            .catch(() => {});
        };
        // The licence ran out: load the stream again on this player, which asks for a new one, and go on as before.
        // The session, analytics, watched seconds and ad breaks of this impression stay; nothing tells the app.
        const renew = async () => {
          const goOn = { position: pendingSeekRef.current ?? video.currentTime, resume: !video.paused };
          renewalRef.current = goOn;
          renewal.begin();
          setRenewing(true);
          const rate = video.playbackRate;
          const audio = audioOptionsFrom(player.getAudioTracks?.() ?? []).active;
          const text = player.getTextTracks().find((t) => t.active && !t.forced) ?? null;
          collector?.beginAd();
          thumbnailsTrackRef.current = null;
          // Loading drops a VMAP's own schedule: no notice for mid-rolls that won't come.
          cuePoints.set([]);
          const end = () => {
            failRenewal = null;
            renewalRef.current = null;
            pendingSeekRef.current = null;
            seeking = false;
            // The recap or an ad still holds the clock itself.
            if (!heldRef.current && !adPlayingRef.current) collector?.endAd();
            if (!cancelled) setRenewing(false);
          };
          try {
            const failed = new Promise<never>((_, reject) => { failRenewal = reject; });
            const loadAgain = async () => {
              await loadAt(goOn.position);
              renewal.loaded();
              await arrived(video);
            };
            await Promise.race([loadAgain(), failed]);
          } catch (err) {
            end();
            // Stopped meanwhile (a limit, the player key), which already told the viewer.
            if (cancelled || !renewal.renewing) return;
            renewal.stop();
            const e = err as ShakaError | null;
            collector?.recordError({ code: e?.code ?? "LOAD_FAILED", category: e?.category ?? null, message: playbackErrorDetail(err) ?? e?.message ?? null });
            const siteRefused = licenseCodeIn(err);
            const limit = limitCodeIn(err);
            if (siteRefused || limit) endSession();
            if (siteRefused) failLicense({ code: siteRefused, message: licenseMessage(siteRefused) });
            else if (limit) failLimit({ code: limit, message: limitMessage(limit), details: {} });
            else fail(licenceRefused(err) ? ACCESS_ENDED_MESSAGE : playbackErrorReport(err));
            return;
          }
          if (cancelled || !renewal.renewing) {
            end();
            return;
          }
          video.playbackRate = rate;
          const audioTrack = audio && player.getAudioTracks ? shakaAudioTrackFor(player.getAudioTracks(), audio) : null;
          if (audioTrack && !audioTrack.active) player.selectAudioTrack?.(audioTrack);
          const texts = player.getTextTracks();
          const sameText = text && texts.find((t) => !t.forced && t.language === text.language && t.label === text.label && t.kind === text.kind);
          player.selectTextTrack(sameText || forcedTextTrackFor(texts, audio?.language));
          setTimeout(bindCueTrack, 0);
          refreshTracks();
          addThumbnails();
          end();
          renewal.done();
          // The viewer moved on while it loaded.
          if (Math.abs(video.currentTime - goOn.position) > 1) video.currentTime = goOn.position;
          lastTime = video.currentTime;
          if (!heldRef.current) setCurrentTime(video.currentTime);
          if (goOn.resume) await video.play().catch(() => { if (!cancelled && !heldRef.current) setPlaying(false); });
          else video.pause();
        };
        renewLicence = () => void renew();
        await loadAt(startTime);
        if (cancelled) return;
        loadDone = true;
        // The manifest's regions arrive right after the load: let them in before the first frame shows.
        if (highlightOnly) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          if (cancelled) return;
          applyHighlight();
        }
        setLoadedStreamId(streamId);
        const subtitleLanguage = prefs.preferredSubtitleLanguage;
        if (subtitleLanguage) {
          const track = player.getTextTracks().find((t) => !t.forced && matchesLanguage(t.language, subtitleLanguage));
          if (track) {
            player.selectTextTrack(track);
            setTimeout(bindCueTrack, 0);
          }
        }
        setState("ready");
        setErrorMsg(null);
        collector?.markReady();
        refreshTracks();
        addThumbnails();
        onReadyRef.current?.();
        // Before the first play: Shaka starts the ad manager on the content's play event, so a pre-roll comes first.
        await requestAds(player);
        if (cancelled) return;
        if (autoPlay) {
          // Browsers refuse to start with sound before the viewer has touched the page: start muted then, and the
          // player offers a "Turn sound on" button.
          const kick = () => {
            if (adPlayingRef.current || !video.paused) return;
            const mutedBefore = video.muted;
            void startPlayback(video).then((result) => {
              if (!cancelled && result === "muted" && !mutedBefore) setAutoplayMuted(true);
            });
          };
          kick();
          setTimeout(kick, 300);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const e = err as { code?: number; message?: string };
        if (collector && collector.currentState !== "error") collector.recordError({ code: e?.code ?? "LOAD_FAILED", message: playbackErrorDetail(err) ?? e?.message ?? null });
        const siteRefused = licenseCodeIn(err);
        if (siteRefused) {
          failLicense({ code: siteRefused, message: licenseMessage(siteRefused) });
          return;
        }
        fail(playbackErrorReport(err));
      }
    })();

    return () => {
      cancelled = true;
      holdHandlerRef.current = null;
      accessTokenRef.current = null;
      setLoadedStreamId(null);
      window.removeEventListener("pagehide", endSession);
      document.removeEventListener("visibilitychange", onVisible);
      if (authorizationTimer) clearInterval(authorizationTimer);
      renewalRef.current = null;
      endSession();
      endAds();
      endAnalytics();
      license?.stop();
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("durationchange", onDuration);
      video.removeEventListener("loadedmetadata", onDuration);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("volumechange", onVolumeChange);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("seeking", onSeeking);
      video.removeEventListener("seeked", onSeeked);
      video.textTracks.removeEventListener("addtrack", onAddTrack);
      unbindCueTrack();
      const p = playerRef.current;
      playerRef.current = null;
      if (p) destroyingRef.current = p.destroy();
    };
  }, [streamId, deferLoad, isProtected, drmAuthorizationKey, authorization, drmParameters, deviceName, autoPlay, playerKey, analytics, cmcd, offerId, adTagUrl, highlightOnlyOption, fail, failLimit, failLicense, refreshTracks, bindCueTrack, unbindCueTrack]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.loop = loop ?? false;
  }, [loop]);

  // While an ad plays, the content stays where the ad manager put it.
  const play = useCallback(() => {
    if (renewalRef.current) {
      renewalRef.current.resume = true;
      setPlaying(true);
      return;
    }
    if (!adPlayingRef.current) void videoRef.current?.play().catch(() => {});
  }, []);
  const pause = useCallback(() => {
    if (renewalRef.current) {
      renewalRef.current.resume = false;
      setPlaying(false);
      return;
    }
    videoRef.current?.pause();
  }, []);
  const capHeight = useCallback((maxHeight: number | null) => {
    playerRef.current?.configure({ abr: { restrictions: { maxHeight: maxHeight ?? Number.POSITIVE_INFINITY } } });
  }, []);
  const segmentsAt = useCallback(async (time: number) => {
    const player = playerRef.current;
    const manifest = player?.getManifest?.();
    if (!player || !manifest) return [];
    const active = player.getVariantTracks().find((t) => t.active)?.id ?? null;
    return recapSegmentRequests(manifest.variants, active, time);
  }, []);
  const hold = useCallback((on: boolean) => {
    if (heldRef.current === on) return;
    heldRef.current = on;
    holdHandlerRef.current?.(on);
  }, []);
  const skipSignal = useCallback(() => {
    const video = videoRef.current;
    const signal = activeSignalRef.current;
    if (!video || !signal || adPlayingRef.current || renewalRef.current) return;
    pendingSeekRef.current = null;
    // A span that runs to the end of the film ends it.
    video.currentTime = Number.isFinite(video.duration) ? Math.min(signal.end, video.duration) : signal.end;
  }, []);
  const seek = useCallback((s: number) => {
    const video = videoRef.current;
    if (!video || adPlayingRef.current) return;
    const target = Math.max(0, s);
    if (renewalRef.current) {
      renewalRef.current.position = target;
      return;
    }
    pendingSeekRef.current = target;
    video.currentTime = target;
  }, []);
  const seekBy = useCallback((delta: number) => {
    const video = videoRef.current;
    if (!video || adPlayingRef.current) return null;
    if (renewalRef.current) {
      renewalRef.current.position = seekTarget(renewalRef.current.position, delta, video.duration);
      return renewalRef.current.position;
    }
    const from = video.seeking && pendingSeekRef.current !== null ? pendingSeekRef.current : video.currentTime;
    const target = seekTarget(from, delta, video.duration);
    pendingSeekRef.current = target;
    video.currentTime = target;
    return target;
  }, []);
  const setVolume = useCallback((v: number) => {
    if (videoRef.current) {
      videoRef.current.volume = Math.max(0, Math.min(1, v));
      videoRef.current.muted = false;
    }
  }, []);
  const setMuted = useCallback((m: boolean) => {
    if (videoRef.current) videoRef.current.muted = m;
  }, []);
  const selectTrack = useCallback((track: ShakaTrack) => {
    playerRef.current?.selectVariantTrack(track, true);
    setActiveTrack(track);
  }, []);
  const selectTextTrack = useCallback((track: ShakaTextTrack) => {
    const p = playerRef.current;
    if (!p) return;
    p.selectTextTrack(track);
    setCaptionsVisible(true);
    setActiveTextTrack(track);
    // The native track backing the selection may only exist after Shaka
    // processes the switch; bind on the next tick (addtrack covers the rest).
    setTimeout(bindCueTrack, 0);
  }, [bindCueTrack]);
  // Off turns full subtitles off; the forced track in the audio's language (a sign, a scene in another language)
  // still plays, as Shaka picks it when the film starts.
  const disableCaptions = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    const audioLanguage = p.getAudioTracks?.().find((t) => t.active)?.language;
    const forced = forcedTextTrackFor(p.getTextTracks(), audioLanguage);
    p.selectTextTrack(forced);
    setCaptionsVisible(false);
    setActiveTextTrack(null);
    if (forced) setTimeout(bindCueTrack, 0);
    else unbindCueTrack();
  }, [bindCueTrack, unbindCueTrack]);
  const selectAudio = useCallback((option: AudioOption) => {
    const p = playerRef.current;
    const track = p?.getAudioTracks && shakaAudioTrackFor(p.getAudioTracks(), option);
    if (!p?.selectAudioTrack || !track) return;
    p.selectAudioTrack(track);
    setActiveAudio(option);
    // Shaka moves a forced track to the new language; show its cues.
    setTimeout(bindCueTrack, 0);
  }, [bindCueTrack]);
  const currentAudio = useCallback(() => audioOptionsFrom(playerRef.current?.getAudioTracks?.() ?? []), []);
  const castAccessToken = useCallback(() => accessTokenRef.current?.() ?? null, []);
  const getThumbnail = useCallback(async (time: number) => {
    const p = playerRef.current;
    const trackId = thumbnailsTrackRef.current;
    if (!p?.getThumbnails || trackId === null) return null;
    try {
      return await p.getThumbnails(trackId, time);
    } catch {
      return null;
    }
  }, []);
  const toggleCaptions = useCallback(() => {
    if (captionsVisible) {
      disableCaptions();
      return;
    }
    const p = playerRef.current;
    if (!p) return;
    const track = activeTextTrack ?? p.getTextTracks().find((t) => !t.forced);
    if (track) selectTextTrack(track);
  }, [captionsVisible, activeTextTrack, selectTextTrack, disableCaptions]);

  return {
    renewing,
    hold,
    capHeight,
    segmentsAt,
    videoRef,
    adContainerRef,
    adPlaying,
    adCountdown,
    state,
    errorMsg,
    limitError,
    licenseError,
    playing,
    currentTime,
    duration,
    buffered,
    volume,
    muted,
    autoplayMuted,
    tracks,
    activeTrack,
    textTracks,
    activeTextTrack,
    captionsVisible,
    audioOptions,
    activeAudio,
    castAccessToken,
    loadedStreamId,
    activeCueLines,
    activeSignal,
    skipSignal,
    ended,
    hasClosingCredits,
    highlight,
    play,
    pause,
    seek,
    seekBy,
    setVolume,
    setMuted,
    selectTrack,
    selectTextTrack,
    disableCaptions,
    toggleCaptions,
    selectAudio,
    currentAudio,
    getThumbnail,
    hasThumbnails,
  };
}

/** After a load: resolves once the video is at its start position with a frame to show, or after 8 s regardless. */
function arrived(video: HTMLVideoElement): Promise<void> {
  const there = () => video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !video.seeking;
  if (there()) return Promise.resolve();
  return new Promise((resolve) => {
    const events = ["loadeddata", "canplay", "seeked"];
    const finish = () => {
      clearTimeout(timer);
      for (const event of events) video.removeEventListener(event, check);
      resolve();
    };
    const check = () => { if (there()) finish(); };
    const timer = setTimeout(finish, 8000);
    for (const event of events) video.addEventListener(event, check);
  });
}

/** The video plays on another device (AirPlay, Remote Playback or a Cast session): no ads are requested then. */
function isRemotePlayback(video: HTMLVideoElement): boolean {
  const v = video as HTMLVideoElement & { remote?: { state?: string }; webkitCurrentPlaybackTargetIsWireless?: boolean };
  if (v.remote?.state === "connected" || v.webkitCurrentPlaybackTargetIsWireless === true) return true;
  const cast = (window as { cast?: { framework?: { CastContext?: { getInstance?: () => { getCurrentSession?: () => unknown } } } } }).cast;
  try {
    return cast?.framework?.CastContext?.getInstance?.()?.getCurrentSession?.() != null;
  } catch {
    return false;
  }
}

/** The DRM system's short name, from a key system id. */
function drmName(keySystem: string | undefined): string | null {
  if (!keySystem) return null;
  if (keySystem.includes("widevine")) return "widevine";
  if (keySystem.includes("playready")) return "playready";
  if (keySystem.includes("fps") || keySystem.includes("fairplay")) return "fairplay";
  if (keySystem.includes("clearkey")) return "clearkey";
  return null;
}

const LICENSE_CODE_PATTERN = /"code"\s*:\s*"([A-Z_]+)"/g;

/** A licence request refused by the player key site check: its code, from the response text Shaka keeps. */
function licenseCodeIn(detail: unknown): PlayerLicenseCode | null {
  let text: string;
  try {
    text = JSON.stringify(detail).replace(/\\"/g, '"');
  } catch {
    return null;
  }
  for (const match of text.matchAll(LICENSE_CODE_PATTERN)) {
    if (LICENSE_CODES.has(match[1])) return match[1] as PlayerLicenseCode;
  }
  return null;
}

const LIMIT_CODE_PATTERN = /"code"\s*:\s*"(STREAM_LIMIT|DEVICE_LIMIT|DEVICE_REVOKED|SESSION_REVOKED|PLAYBACK_SESSION_ENDED)"/;

/** A licence request refused by a stream or device limit: Shaka keeps the response text in the error's data. */
function limitCodeIn(detail: unknown): PlaybackLimitCode | null {
  let text: string;
  try {
    text = JSON.stringify(detail);
  } catch {
    return null;
  }
  const match = LIMIT_CODE_PATTERN.exec(text.replace(/\\"/g, '"'));
  return match ? (match[1] as PlaybackLimitCode) : null;
}
