/** The subtitle sizes the viewer can pick in Settings, as a factor of the default (Medium). */
export const SUBTITLE_SIZES = [
  { id: "small", label: "Small", scale: 0.8 },
  { id: "medium", label: "Medium", scale: 1 },
  { id: "large", label: "Large", scale: 1.25 },
  { id: "x-large", label: "Extra large", scale: 1.5 },
] as const;

export type SubtitleSize = (typeof SUBTITLE_SIZES)[number]["id"];

export const DEFAULT_SUBTITLE_SIZE: SubtitleSize = "medium";

const STORAGE_KEY = "eyzflow-player:subtitle-size";

export function isSubtitleSize(value: unknown): value is SubtitleSize {
  return SUBTITLE_SIZES.some((s) => s.id === value);
}

export function subtitleScale(size: SubtitleSize): number {
  return SUBTITLE_SIZES.find((s) => s.id === size)?.scale ?? 1;
}

export function subtitleSizeLabel(size: SubtitleSize): string {
  return SUBTITLE_SIZES.find((s) => s.id === size)?.label ?? "Medium";
}

/** The size this browser's viewer picked last, else Medium. */
export function readSubtitleSize(storage: Pick<Storage, "getItem"> | null = safeStorage()): SubtitleSize {
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    return isSubtitleSize(stored) ? stored : DEFAULT_SUBTITLE_SIZE;
  } catch {
    return DEFAULT_SUBTITLE_SIZE;
  }
}

/** Remembers the viewer's pick in this browser; private modes that refuse storage just don't remember it. */
export function saveSubtitleSize(size: SubtitleSize, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, size);
  } catch {
    // Storage full or refused: the pick holds for this page only.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
