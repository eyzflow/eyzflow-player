export type ShakaTrack = {
  id: number;
  active: boolean;
  type: string;
  bandwidth: number;
  language: string;
  label: string | null;
  kind: string | null;
  width: number | null;
  height: number | null;
  frameRate: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  mimeType: string | null;
};

export type ShakaTextTrack = {
  id: number;
  active: boolean;
  type: string;
  language: string;
  label: string | null;
  kind: string | null;
  mimeType: string | null;
  /** A forced track (HLS `FORCED=YES`, DASH role `forced-subtitle`): only the lines in another language than the audio. */
  forced?: boolean;
};

/** An audio track (shaka.extern.AudioTrack), the part the player reads. */
export type ShakaAudioTrack = {
  active: boolean;
  language: string;
  label: string | null;
  channelsCount: number | null;
  roles: string[];
};

export type ShakaNetworkingEngine = {
  registerRequestFilter: (
    fn: (type: number, request: { headers: Record<string, string> }) => void | Promise<void>,
  ) => void;
};

export type ShakaPlayerApi = {
  configure: (config: unknown) => void;
  attach: (video: HTMLVideoElement) => Promise<void>;
  load: (uri: string, startTime?: number | null) => Promise<void>;
  /** Where playback starts, while the content loads (Shaka 4.3+). */
  updateStartTime?: (startTime: number | null) => void;
  unload: () => Promise<void>;
  destroy: () => Promise<void>;
  addEventListener: (event: string, fn: (e: Event) => void) => void;
  removeEventListener: (event: string, fn: (e: Event) => void) => void;
  getNetworkingEngine: () => ShakaNetworkingEngine;
  getVariantTracks: () => ShakaTrack[];
  getTextTracks: () => ShakaTextTrack[];
  selectVariantTrack: (track: ShakaTrack, clearBuffer?: boolean) => void;
  /** Selecting a track shows it; passing null unloads/hides text. */
  selectTextTrack: (track: ShakaTextTrack | null) => void;
  getAudioTracks?: () => ShakaAudioTrack[];
  selectAudioTrack?: (track: ShakaAudioTrack) => void;
  isLive?: () => boolean;
  /** The key system in use once a licence was asked for (e.g. "com.widevine.alpha"). */
  drmInfo?: () => { keySystem?: string } | null;
  /** Adds a thumbnails track (e.g. WebVTT sprites) next to the manifest's. Resolves with its track. */
  addThumbnailsTrack?: (uri: string, mimeType?: string) => Promise<{ id: number }>;
  getThumbnails?: (trackId: number | null, time: number) => Promise<ShakaThumbnail | null>;
  /** Null in builds without the ads module. */
  getAdManager?: () => ShakaAdManager | null;
  /** The parsed manifest, with its variants and their segment indexes; null before a load. */
  getManifest?: () => { variants: import("./recap-preload").VariantLike[] } | null;
};

/** A seek bar preview (shaka.extern.Thumbnail): one tile of `uris[0]`, at positionX/positionY, width × height. */
export type ShakaThumbnail = {
  uris: string[];
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  imageWidth: number;
  imageHeight: number;
  startTime: number;
  duration: number;
};

/** The ad playing now (shaka.extern.IAd), the part the player reads. */
export type ShakaAd = {
  isLinear: () => boolean;
};

/** Shaka's ad manager (shaka.extern.IAdManager), the client-side part the player uses. */
export type ShakaAdManager = {
  setContainers: (clientSideAdContainer: HTMLElement, serverSideAdContainer: HTMLElement) => void;
  requestClientSideAds: (imaRequest: ImaAdsRequest, adsRenderingSettings: unknown | null) => void;
  getCurrentAd: () => ShakaAd | null;
  /** Releases IMA (its ads manager, schedule and loader); the next request sets it up again. */
  onAssetUnload: () => void;
  addEventListener: (event: string, fn: (e: Event) => void) => void;
  removeEventListener: (event: string, fn: (e: Event) => void) => void;
};

/** Events of Shaka's ad manager (shaka.ads.Utils), the ones the player listens to. */
export const SHAKA_AD_EVENTS = {
  STARTED: "ad-started",
  STOPPED: "ad-stopped",
  ALL_COMPLETED: "all-ads-completed",
  ERROR: "ad-error",
  /** A VMAP tag loaded: its breaks as `cuepoints` ({ start }: 0 pre-roll, -1 post-roll). */
  CUEPOINTS_CHANGED: "ad-cue-points-changed",
} as const;

/** google.ima.AdsRequest, the fields the player sets. */
export type ImaAdsRequest = {
  adTagUrl: string;
  linearAdSlotWidth: number;
  linearAdSlotHeight: number;
  nonLinearAdSlotWidth: number;
  nonLinearAdSlotHeight: number;
  vastLoadTimeout: number;
  setAdWillAutoPlay: (autoPlay: boolean) => void;
  setAdWillPlayMuted: (muted: boolean) => void;
};

/** google.ima.AdsRenderingSettings, the fields the player sets. */
export type ImaAdsRenderingSettings = {
  /** The ad media file's bitrate to pick, kbit/s; -1 (the default) leaves it to IMA. */
  bitrate: number;
};

/** window.google.ima: the client-side IMA SDK, the part the player uses. */
export type ImaGlobal = {
  AdsLoader: unknown;
  AdsRequest: new () => ImaAdsRequest;
  AdsRenderingSettings: new () => ImaAdsRenderingSettings;
};

/** The error Shaka reports (shaka.util.Error): severity 2 is critical (playback stopped). */
export type ShakaError = { code?: number; category?: number; severity?: number; message?: string; data?: unknown[] };

export type ShakaPlayerConstructor = {
  new (): ShakaPlayerApi;
  isBrowserSupported: () => boolean;
};

export type ShakaNet = {
  NetworkingEngine: {
    RequestType: { LICENSE: number };
  };
};

export type ShakaGlobal = {
  polyfill: {
    installAll: () => void;
    /** Safari's legacy (WebKit-prefixed) FairPlay path; a no-op where window.WebKitMediaKeys doesn't exist. */
    PatchedMediaKeysApple?: { install: (enableUninstall?: boolean) => void };
  };
  Player: ShakaPlayerConstructor;
  net: ShakaNet;
};
