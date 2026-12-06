import { Icon } from "./icons";

type Props = { label: string; onBack: () => void };

/** Leaves the player (the app's own back), at the top left before the title. */
export function BackButton({ label, onBack }: Props) {
  return (
    <button type="button" className="eyz-btn eyz-btn--back eyz-glass" onClick={onBack} aria-label={label} data-tooltip={label}>
      <Icon name="chevronLeft" />
    </button>
  );
}
