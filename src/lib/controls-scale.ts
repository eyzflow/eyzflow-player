/** The control bar's size factor: 1 is the standard size, 2 the largest. */
export const CONTROLS_SCALE_MIN = 1;
export const CONTROLS_SCALE_MAX = 2;

/**
 * The control bar's size factor from the config's `theme.controlsScale` (or the `controlsScale` prop): a number clamped
 * to 1–2. Anything else (absent, not a number, NaN) is 1, so a config without it looks as before.
 */
export function controlsScale(value: unknown): number {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return CONTROLS_SCALE_MIN;
  return Math.min(CONTROLS_SCALE_MAX, Math.max(CONTROLS_SCALE_MIN, n));
}
