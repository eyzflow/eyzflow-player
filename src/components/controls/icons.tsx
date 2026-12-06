// 24px line icons (1.8 stroke, round caps) used by the controls. Play, pause and the small marks inside some icons are
// filled so they read at a glance.

const ICONS = {
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" />,
  pause: (
    <>
      <rect x="6.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  volumeUp: (
    <>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </>
  ),
  volumeDown: (
    <>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    </>
  ),
  volumeOff: (
    <>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </>
  ),
  captions: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M7 12h3M13 12h4M7 15.5h6M15.5 15.5h1.5" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 17h4M12 17h8" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
  fullscreen: <path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4" />,
  fullscreenExit: <path d="M8 4v4H4M16 4v4h4M8 20v-4H4M16 20v-4h4" />,
  pip: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <rect x="12" y="11.5" width="6.5" height="5" rx="1" fill="currentColor" />
    </>
  ),
  cast: (
    <>
      <path d="M3 8.5V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5" />
      <path d="M3 12a7 7 0 0 1 7 7M3 15.5a3.5 3.5 0 0 1 3.5 3.5" />
      <path d="M3 19h.01" />
    </>
  ),
  castConnected: (
    <>
      <path d="M3 8.5V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5" />
      <path d="M3 12a7 7 0 0 1 7 7M3 15.5a3.5 3.5 0 0 1 3.5 3.5" />
      <path d="M3 19h.01" />
      <path d="M7 8.5h10v7h-3.2A10 10 0 0 0 7 9.6z" fill="currentColor" stroke="none" />
    </>
  ),
  airplay: (
    <>
      <path d="M6 17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-1" />
      <path d="M12 14.5l5 6H7z" fill="currentColor" />
    </>
  ),
  audio: <path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  chevronLeft: <path d="M15 18l-6-6 6-6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  speed: (
    <>
      <path d="M4 16a8 8 0 1 1 16 0" />
      <path d="M12 15l4-4" />
    </>
  ),
  tune: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  skipNext: (
    <>
      <path d="M6 6l9 6-9 6z" fill="currentColor" />
      <path d="M18.5 6v12" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  textSize: <path d="M3 18l5-12 5 12M4.7 14h6.6M15 18l3-7.5 3 7.5M16 15.5h4" />,
  episodes: (
    <>
      <rect x="7" y="3" width="14" height="13" rx="2" />
      <path d="M3 7v11a2 2 0 0 0 2 2h11" />
      <path d="M12.5 7.5v4l3.5-2z" fill="currentColor" />
    </>
  ),
  recap: (
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
      <path d="M3 3.5v4h4" />
      <path d="M12 8v4.5l3 1.8" />
    </>
  ),
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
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
      {ICONS[name]}
    </svg>
  );
}
