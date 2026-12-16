const PATHS: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5",
  services: "M4 7h16M4 12h16M4 17h10",
  calendar: "M7 3v3m10-3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z",
  users: "M16 20v-1.5A3.5 3.5 0 0 0 12.5 15h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm10 9v-1.5a3.5 3.5 0 0 0-2.6-3.4M16 11a3 3 0 1 0 0-6",
  clipboard: "M9 4h6v3H9V4Zm-2 2H6a1 1 0 0 0-1 1v13h14V7a1 1 0 0 0-1-1h-1M8 12h8m-8 4h5",
  shield: "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Zm-2.5 9 2 2 3.5-4",
  wallet: "M4 7h13a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2V7Zm0 0a2 2 0 0 1 2-2h9M16 13h3",
  bell: "M15 17H9m9 0h1a1 1 0 0 0 .8-1.6L18 13V9a6 6 0 1 0-12 0v4l-1.8 2.4A1 1 0 0 0 5 17h14ZM10 20a2 2 0 0 0 4 0",
  settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8-3.5a8 8 0 0 0-.2-1.8l2-1.5-2-3.4-2.3 1a8 8 0 0 0-3-1.7L14 2h-4l-.5 2.6a8 8 0 0 0-3 1.7l-2.3-1-2 3.4 2 1.5A8 8 0 0 0 4 12c0 .6.1 1.2.2 1.8l-2 1.5 2 3.4 2.3-1a8 8 0 0 0 3 1.7L10 22h4l.5-2.6a8 8 0 0 0 3-1.7l2.3 1 2-3.4-2-1.5c.1-.6.2-1.2.2-1.8Z",
  logout: "M15 12H4m0 0 3-3m-3 3 3 3M10 5h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8",
  plus: "M12 5v14M5 12h14",
  arrow: "M5 12h14m0 0-6-6m6 6-6 6",
  chevron: "M9 6l6 6-6 6",
  check: "M4 12.5 9 17.5 20 6.5",
  clock: "M12 7v5l3 2m-3 8a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
  document: "M7 3h7l4 4v14H7V3Zm7 0v4h4M9.5 12h6m-6 4h6",
  mail: "M3 6h18v12H3V6Zm0 0 9 7 9-7",
  alert: "M12 4 3 20h18L12 4Zm0 5v5m0 3v.5",
  pin: "M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  heart: "M12 20s-7-4.5-7-9.5A3.9 3.9 0 0 1 12 7a3.9 3.9 0 0 1 7 3.5C19 15.5 12 20 12 20Z",
  sparkle: "M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Zm7 10 .9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9.9-2.3Z",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6 6 18",
};

export function Icon({
  name,
  size = 20,
  className = "",
  strokeWidth = 1.8,
}: {
  name: keyof typeof PATHS | string;
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  const path = PATHS[name] ?? PATHS.sparkle;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d={path} />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-turquoise-300 via-turquoise-500 to-teal-700 shadow-card">
        <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden="true">
          <path
            d="M7 8h18L13 24h12"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="leading-tight">
        <span className="block text-base font-bold tracking-[0.18em] text-ink-900">ZEINANGE</span>
        <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-teal-700">
          Accompagnement à domicile
        </span>
      </span>
    </span>
  );
}
