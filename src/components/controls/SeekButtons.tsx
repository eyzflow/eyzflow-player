import { useState } from "react";
import { Icon } from "./icons";

/** A circular arrow back or forward, with the seconds inside when given. */
export function SeekIcon({ direction, seconds, size = 24 }: { direction: "replay" | "forward"; seconds?: number; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g transform={direction === "forward" ? "matrix(-1 0 0 1 24 0)" : undefined}>
        <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
        <path d="M6.5 3v4h4" />
      </g>
      {seconds !== undefined && (
        <text
          x="12"
          y="15"
          textAnchor="middle"
          fontSize={seconds >= 100 ? 5 : 6.5}
          fontWeight="700"
          fill="currentColor"
          stroke="none"
          fontFamily="Inter, system-ui, -apple-system, sans-serif"
        >
          {seconds}
        </text>
      )}
    </svg>
  );
}

type StepProps = {
  direction: "back" | "forward";
  seconds: number;
  onStep: () => void;
  className: string;
  iconSize: number;
};

/** Back or forward by `seconds`; the arrow turns again on every press. */
export function SeekStepButton({ direction, seconds, onStep, className, iconSize }: StepProps) {
  const [spin, setSpin] = useState(0);
  const label = direction === "back" ? `Back ${seconds} seconds` : `Forward ${seconds} seconds`;
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        setSpin((n) => n + 1);
        onStep();
      }}
      aria-label={label}
    >
      <span key={spin} className={`eyz-seek-buttons__icon${spin ? ` eyz-seek-buttons__icon--spin-${direction}` : ""}`}>
        <SeekIcon direction={direction === "back" ? "replay" : "forward"} seconds={seconds} size={iconSize} />
      </span>
    </button>
  );
}

type Props = {
  seconds: number;
  playing: boolean;
  onBack: () => void;
  onForward: () => void;
  onTogglePlay: () => void;
};

/**
 * Back, play/pause and forward in the middle of the player, on narrow players (wide ones have them in the control
 * panel). They show and hide with the controls.
 */
export function SeekButtons({ seconds, playing, onBack, onForward, onTogglePlay }: Props) {
  return (
    <div className="eyz-seek-buttons">
      <SeekStepButton direction="back" seconds={seconds} onStep={onBack} className="eyz-seek-buttons__step" iconSize={30} />
      <button type="button" className="eyz-seek-buttons__play" onClick={onTogglePlay} aria-label={playing ? "Pause" : "Play"}>
        <Icon name={playing ? "pause" : "play"} size={32} />
      </button>
      <SeekStepButton direction="forward" seconds={seconds} onStep={onForward} className="eyz-seek-buttons__step" iconSize={30} />
    </div>
  );
}
