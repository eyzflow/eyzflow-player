import type { ShakaTrack, ShakaTextTrack, ShakaThumbnail } from "../../lib/shaka-types";
import type { PlayerFeatures } from "../../lib/config-types";
import type { AudioOption } from "../../lib/media-tracks";
import { PlayPauseButton } from "./PlayPauseButton";
import { SeekBar } from "./SeekBar";
import { ElapsedTime, RemainingTime } from "./TimeDisplay";
import { SeekStepButton } from "./SeekButtons";
import { VolumeControl } from "./VolumeControl";
import { CaptionsButton } from "./CaptionsButton";
import { SettingsMenu } from "./SettingsMenu";
import { CastButton } from "./CastButton";
import { AirPlayButton } from "./AirPlayButton";
import { PipButton } from "./PipButton";
import { FullscreenButton } from "./FullscreenButton";
import { Icon } from "./icons";
import { BackButton } from "./BackButton";
import type { SubtitleSize } from "../../lib/subtitle-size";

type Props = {
  /** The Recap icon beside the other buttons, while a recap is offered (see recap-offer.ts); absent otherwise. */
  recap?: { label: string; onOpen: () => void };
  /** The Next episode button, on an episode with one after it (EYF-557); pointing at it shows that episode. */
  nextEpisode?: { label: string; badge: string; title: string; image?: string; description?: string; onPlay: () => void };
  /** The Episodes button, on an episode of a series the player knows; opens the Episodes panel. */
  episodes?: { label: string; onOpen: () => void };
  playing: boolean;
  currentTime: number;
  duration: number;
  buffered: number;
  volume: number;
  muted: boolean;
  tracks: ShakaTrack[];
  activeTrack: ShakaTrack | null;
  textTracks: ShakaTextTrack[];
  activeTextTrack: ShakaTextTrack | null;
  captionsVisible: boolean;
  audioOptions: AudioOption[];
  activeAudio: AudioOption | null;
  features: PlayerFeatures;
  /** The Cast button: shown once a Cast device can be picked. */
  cast?: { available: boolean; casting: boolean; deviceName: string | null; onToggle: () => void };
  videoRef: React.RefObject<HTMLVideoElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onPlay: () => void;
  onPause: () => void;
  onSeek: (s: number) => void;
  onVolume: (v: number) => void;
  onMute: (m: boolean) => void;
  onSelectTrack: (t: ShakaTrack) => void;
  onSelectTextTrack: (t: ShakaTextTrack) => void;
  onCaptionsOff: () => void;
  onSelectAudio: (option: AudioOption) => void;
  onToggleCaptions: () => void;
  onMenuOpenChange?: (open: boolean) => void;
  /** The seek bar preview at a time; absent without a thumbnails track. */
  getThumbnail?: (time: number) => Promise<ShakaThumbnail | null>;
  /** A drag on the seek bar started (true) or ended (false). */
  onScrub?: (active: boolean) => void;
  /** The film's title, at the top left. */
  title?: string;
  /** The subtitle size the viewer picked, and the Settings menu's way to change it. */
  subtitleSize?: SubtitleSize;
  onSubtitleSize?: (size: SubtitleSize) => void;
  /** The app's back button, before the title; absent without `onBack`. */
  back?: { label: string; onBack: () => void };
  /** Back and forward in the panel: how far, and the steps. Absent: no buttons. */
  seek?: { seconds: number; onBack: () => void; onForward: () => void };
};

export function ControlBar({
  playing, currentTime, duration, buffered,
  volume, muted,
  tracks, activeTrack, textTracks, activeTextTrack, captionsVisible,
  audioOptions, activeAudio,
  features, cast,
  videoRef, containerRef,
  onPlay, onPause, onSeek,
  onVolume, onMute,
  onSelectTrack, onSelectTextTrack, onCaptionsOff, onSelectAudio, onToggleCaptions,
  onMenuOpenChange,
  getThumbnail,
  recap,
  nextEpisode,
  episodes,
  onScrub,
  title,
  back,
  subtitleSize,
  onSubtitleSize,
  seek,
}: Props) {
  return (
    <>
      <div className="eyz-topbar">
        <div className="eyz-topbar__start">
          {back && <BackButton label={back.label} onBack={back.onBack} />}
          {title && <div className="eyz-topbar__title" title={title}>{title}</div>}
        </div>
        <div className="eyz-topbar__actions eyz-glass">
          {features.captions && textTracks.length > 0 && (
            <CaptionsButton visible={captionsVisible} onToggle={onToggleCaptions} />
          )}
          <SettingsMenu
            videoRef={videoRef}
            tracks={tracks}
            activeTrack={activeTrack}
            textTracks={textTracks}
            activeTextTrack={activeTextTrack}
            captionsVisible={captionsVisible}
            audioOptions={audioOptions}
            activeAudio={activeAudio}
            // Quality and speed belong to the video in this browser; the TV picks its own.
            showQuality={features.qualitySelector && !cast?.casting}
            showSpeed={!cast?.casting}
            showSubtitles={features.captions}
            onSelectTrack={onSelectTrack}
            onSelectTextTrack={onSelectTextTrack}
            onCaptionsOff={onCaptionsOff}
            onSelectAudio={onSelectAudio}
            subtitleSize={subtitleSize}
            onSubtitleSize={onSubtitleSize}
            onOpenChange={onMenuOpenChange}
          />
          {features.pip && <PipButton videoRef={videoRef} />}
          {features.airplay && <AirPlayButton videoRef={videoRef} />}
          {features.chromecast && cast?.available && (
            <CastButton casting={cast.casting} deviceName={cast.deviceName} onClick={cast.onToggle} />
          )}
          <FullscreenButton containerRef={containerRef} />
        </div>
      </div>
      <div className="eyz-controls">
        <div className="eyz-controls-panel eyz-glass">
          <div className="eyz-controls-seek">
            <ElapsedTime currentTime={currentTime} />
            <SeekBar currentTime={currentTime} duration={duration} buffered={buffered} onSeek={onSeek} getThumbnail={getThumbnail} onScrub={onScrub} />
            <RemainingTime currentTime={currentTime} duration={duration} />
          </div>
          <div className="eyz-controls-row">
            <div className="eyz-controls-left">
              <VolumeControl volume={volume} muted={muted} onMute={onMute} onVolume={onVolume} />
            </div>
            <div className="eyz-controls-center">
              {seek && (
                <SeekStepButton direction="back" seconds={seek.seconds} onStep={seek.onBack} className="eyz-btn eyz-btn--step" iconSize={28} />
              )}
              <PlayPauseButton playing={playing} onClick={playing ? onPause : onPlay} />
              {seek && (
                <SeekStepButton direction="forward" seconds={seek.seconds} onStep={seek.onForward} className="eyz-btn eyz-btn--step" iconSize={28} />
              )}
            </div>
            <div className="eyz-controls-right">
              {recap && (
                <button type="button" className="eyz-btn eyz-btn--recap" onClick={recap.onOpen} aria-label={recap.label} data-tooltip={recap.label}>
                  <Icon name="recap" />
                </button>
              )}
              {episodes && (
                <button type="button" className="eyz-btn eyz-btn--episodes" onClick={episodes.onOpen} aria-label={episodes.label} data-tooltip={episodes.label}>
                  <Icon name="episodes" />
                </button>
              )}
              {nextEpisode && (
                <div className="eyz-next-episode">
                  <button
                    type="button"
                    className="eyz-next"
                    onClick={nextEpisode.onPlay}
                    aria-label={`${nextEpisode.label}: ${nextEpisode.badge} ${nextEpisode.title}`.trim()}
                  >
                    <span
                      className="eyz-next__poster"
                      aria-hidden="true"
                      style={nextEpisode.image ? { backgroundImage: `url("${nextEpisode.image.replace(/"/g, "%22")}")` } : undefined}
                    />
                    <span className="eyz-next__label">{nextEpisode.label}</span>
                    <Icon name="skipNext" size={18} />
                  </button>
                  <div className="eyz-next-episode__card" aria-hidden="true">
                    <span className="eyz-next-episode__label">{nextEpisode.label}</span>
                    <div className="eyz-next-episode__body">
                      {nextEpisode.image && <img className="eyz-next-episode__image" src={nextEpisode.image} alt="" loading="lazy" />}
                      <div className="eyz-next-episode__text">
                        <span className="eyz-next-episode__title">
                          {nextEpisode.badge && <b>{nextEpisode.badge}</b>} {nextEpisode.title}
                        </span>
                        {nextEpisode.description && <span className="eyz-next-episode__description">{nextEpisode.description}</span>}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
