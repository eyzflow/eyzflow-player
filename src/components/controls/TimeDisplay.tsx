import { formatTime } from "../../lib/format-time";

type Props = { currentTime: number; duration: number };

/** The time played, left of the seek bar. */
export function ElapsedTime({ currentTime }: Pick<Props, "currentTime">) {
  return <span className="eyz-time eyz-time--elapsed">{formatTime(currentTime)}</span>;
}

/** The time left, right of the seek bar. Without a known duration it shows nothing. */
export function RemainingTime({ currentTime, duration }: Props) {
  const known = Number.isFinite(duration) && duration > 0;
  return (
    <span className="eyz-time eyz-time--remaining">
      {known ? `−${formatTime(Math.max(0, duration - currentTime))}` : ""}
    </span>
  );
}
