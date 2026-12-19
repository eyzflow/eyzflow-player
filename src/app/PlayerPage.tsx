import { EYZFlowPlayer } from "../components/EYZFlowPlayer";
import { DEFAULT_FEATURES, type PlayerConfig } from "../lib/config-types";
import type { SignalOverlayContext } from "../lib/signal-overlay";
import type { EndScreenOptions } from "../lib/end-screen";
import type { WatchProgressStore } from "../lib/watch-progress";

export function PlayerPage() {
  const params = new URLSearchParams(window.location.search);
  const streamId = params.get("streamId");
  const configId = params.get("configId") ?? undefined;
  const drmKey = params.get("drmKey") ?? undefined;
  const storefrontId = params.get("storefrontId") ?? undefined;
  const playerKey = params.get("playerKey") ?? undefined;
  const analytics = params.get("analytics") !== "false";
  const autoPlay = params.get("autoPlay") !== "false";
  // For trying an ad tag without a remote config: turns ads on with this tag (replaces the config's features).
  const adTag = params.get("adTag");
  // Shows three placeholder films at the closing credits and after the end, as a renderOverlay example.
  const overlayDemo = params.get("overlayDemo") === "1";
  // The built-in end screen with placeholder films: "Up next" is `streamId`-2, the row `streamId`-a, -b, -c.
  const endScreenDemo = params.get("endScreenDemo") === "1";
  // The Cast receiver to try without a remote config (e.g. A534F914, the EYZFlow receiver, for protected streams).
  const castAppId = params.get("castAppId");
  // Watch progress: `catalogueId` saves it (to the EYZFlow watch history with `drmKey` and `storefrontId`);
  // `progressLog=1` logs the saves to the console instead. `startTime` is the resume point.
  const catalogueId = params.get("catalogueId") ?? undefined;
  const startTime = params.has("startTime") ? Number(params.get("startTime")) : undefined;
  // `playback=highlight` plays only the stream's highlight (Stream → Signals), muted, as a preview.
  const playback = params.get("playback") === "highlight" ? "highlight" : undefined;
  const progressLog = params.get("progressLog") === "1" ? loggingProgressStore : undefined;
  // Recap: `recap=0` turns it off, `recap=<url>` reads that recap VTT instead of the stream's own.
  const recapParam = params.get("recap");
  const recap = recapParam === null ? undefined : recapParam === "0" || recapParam === "false" ? false : recapParam;
  // `lastWatchedAt=2026-11-20` tries a resume after a long break; `seasonRecap=<url>` a season recap at the start.
  const lastWatchedAt = params.get("lastWatchedAt") ?? undefined;
  const seasonRecap = params.get("seasonRecap") ?? undefined;
// `recapVideo=1` plays the slides' moments of the film on their photos, `recapVideo=0` keeps stills (else the config).
const recapVideoParam = params.get("recapVideo");
const recapVideo = recapVideoParam === null ? undefined : recapVideoParam === "1";
// `recapSound=1` starts recap video with the film's sound, `recapSound=0` without (else the config; the viewer's own choice wins).
const recapSoundParam = params.get("recapSound");
const recapSound = recapSoundParam === null ? undefined : recapSoundParam === "1";
  // `openRecap=1` opens the recap on start, as after an app's Recap button (`findRecapOffer`).
  const openRecapOnStart = params.get("openRecap") === "1";
  // `back=1` shows the back button at the top left (onBack), going back in the browser's history.
  const showBack = params.get("back") === "1";
  // `controlsScale=1.5` tries a larger control bar (theme.controlsScale, 1–2).
  const controlsScaleParam = params.has("controlsScale") ? Number(params.get("controlsScale")) : undefined;
  const startBitrateParam = params.has("startBitrate") ? Number(params.get("startBitrate")) : undefined;
  // `loop=1` turns the config's loop on (with `playback=highlight`, the highlight starts again at its end).
  const loop = params.get("loop") === "1";
  const config: Partial<PlayerConfig> | undefined =
    adTag || castAppId || loop
      ? {
          ...((adTag || loop) && { features: { ...DEFAULT_FEATURES, ...(adTag && { ads: true }), ...(loop && { loop: true }) } }),
          ...(adTag && { ads: { adTagUrl: adTag } }),
          ...(castAppId && { cast: { receiverAppId: castAppId } }),
        }
      : undefined;

  if (!streamId) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          background: "#0a0a0a",
          color: "#737373",
          fontFamily: "system-ui, sans-serif",
          fontSize: 14,
        }}
      >
        Missing <code style={{ marginLeft: 6, color: "#8b87ff" }}>?streamId=</code>
      </div>
    );
  }

  return (
    <div style={{ width: "100vw", height: "100vh", background: "#000" }}>
      <EYZFlowPlayer
        streamId={streamId}
        onBack={showBack ? () => window.history.back() : undefined}
        playerKey={playerKey}
        analytics={analytics}
        configId={configId}
        config={config}
        drmAuthorizationKey={drmKey}
        title={params.get("title") ?? undefined}
        poster={params.get("poster") ?? undefined}
        storefrontId={storefrontId}
        autoPlay={autoPlay}
        isProtected={params.get("protected") === "false" ? false : undefined}
        catalogueId={catalogueId}
        watchProgressStore={progressLog}
        startTime={startTime}
        playback={playback}
        onHighlightEnd={() => console.info("[EYZFlowPlayer] highlight ended")}
        recap={recap}
        lastWatchedAt={lastWatchedAt}
        seasonRecap={seasonRecap}
        recapVideo={recapVideo}
        recapSound={recapSound}
        openRecapOnStart={openRecapOnStart}
          controlsScale={controlsScaleParam}
        startBitrate={startBitrateParam}
        onRecapOpen={(r) => console.info("[demo] recap opened", JSON.stringify(r))}
        onRecapClose={() => console.info("[demo] recap closed")}
        renderOverlay={overlayDemo ? similarFilms : undefined}
        endScreen={endScreenDemo ? demoEndScreen(streamId) : undefined}
        fill
      />
    </div>
  );
}

/** Logs each watch progress save instead of sending it. */
const loggingProgressStore: WatchProgressStore = {
  save: (progress, { final }) => console.info("[demo] watch progress", JSON.stringify({ ...progress, final })),
};

/** The overlay example: three cards at the closing credits or after the film ended. */
function similarFilms({ signal, ended, controls }: SignalOverlayContext) {
  if (signal?.type !== "closing_credits" && !ended) return null;
  return (
    <div
      style={{
        position: "absolute",
        right: 24,
        bottom: 24,
        maxWidth: "calc(100% - 48px)",
        padding: 16,
        borderRadius: 12,
        background: "rgba(10, 10, 10, 0.82)",
        color: "#fafafa",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 12, fontSize: 14 }}>
        <strong>Similar films</strong>
        {!ended && (
          <button type="button" onClick={controls.dismiss} style={{ background: "none", border: 0, color: "#a3a3a3", cursor: "pointer" }}>
            Watch the credits
          </button>
        )}
      </div>
      <div style={{ display: "flex", gap: 12, overflowX: "auto" }}>
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => console.info(`[demo] picked similar film ${n}`)}
            style={{
              width: 140,
              aspectRatio: "16 / 9",
              flexShrink: 0,
              border: "1px solid rgba(255,255,255,0.2)",
              borderRadius: 8,
              background: `linear-gradient(135deg, hsl(${n * 70}, 45%, 35%), hsl(${n * 70 + 40}, 45%, 20%))`,
              color: "#fff",
              cursor: "pointer",
            }}
          >
            Film {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A 16:9 placeholder poster, as a data URL. */
function demoPoster(hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},55%,42%)"/><stop offset="1" stop-color="hsl(${hue + 50},55%,18%)"/></linearGradient></defs><rect width="16" height="9" fill="url(#g)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function demoEndScreen(streamId: string): EndScreenOptions {
  return {
    nextUp: {
      streamId: `${streamId}-2`,
      title: "Episode 2: The Return",
      description: "The crew follows a signal to the edge of charted space, where nothing is what it seems.",
      poster: demoPoster(200),
      badge: "S1 E2",
    },
    items: ["a", "b", "c"].map((id, i) => ({
      streamId: `${streamId}-${id}`,
      title: ["Northern Lights", "The Long Shore", "City of Glass"][i],
      poster: demoPoster(20 + i * 90),
      duration: [5520, 6300, 4980][i],
      badge: i === 0 ? "New" : undefined,
    })),
    onSelect: (item, { autoplay }) => console.info(`[demo] end screen picked ${item.streamId}${autoplay ? " (autoplay)" : ""}`),
  };
}
