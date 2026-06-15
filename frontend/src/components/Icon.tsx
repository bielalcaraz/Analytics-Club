export type IconName =
  | "grid"
  | "upload"
  | "chart"
  | "database"
  | "settings"
  | "moon"
  | "sun"
  | "plus"
  | "package"
  | "trending-up"
  | "clock"
  | "layers"
  | "file"
  | "sparkle"
  | "check"
  | "download"
  | "alert-triangle"
  | "cloud-upload"
  | "users"
  | "help-circle"
  | "x"
  | "chevron-down";

const PATHS: Record<IconName, React.ReactNode> = {
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  upload: <path d="M12 3v12M7 8l5-5 5 5M5 21h14" />,
  chart: <path d="M3 3v18h18M7 14l3-3 3 3 5-5" />,
  database: <path d="M4 4h16v4H4zM4 10h16v4H4zM4 16h16v4H4z" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 1v6m0 10v6M4.2 4.2l4.3 4.3m7 7l4.3 4.3M1 12h6m10 0h6" />
    </>
  ),
  moon: <path d="M21 12.8A9 9 0 1111.2 3 7 7 0 0021 12.8z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="5" />
      <path d="M12 1v2m0 18v2M4.2 4.2l1.4 1.4m12.8 12.8l1.4 1.4M1 12h2m18 0h2M4.2 19.8l1.4-1.4m12.8-12.8l1.4-1.4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  package: <path d="M4 4h16v16H4zM4 9h16M9 4v16" />,
  "trending-up": (
    <>
      <path d="M3 3v18h18" />
      <path d="M7 13l3-3 4 4 5-6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 3" />
    </>
  ),
  layers: (
    <>
      <path d="M12 2L2 7v10l10 5 10-5V7z" />
      <path d="M2 7l10 5 10-5" />
    </>
  ),
  file: <path d="M4 4h16v16H4zM4 9h16M9 4v16" />,
  sparkle: <path d="M12 2l2.4 7.4H22l-6 4.6 2.3 7.4-6.3-4.6L5.7 21.4 8 14 2 9.4h7.6z" />,
  check: <path d="M5 13l4 4L19 7" />,
  download: <path d="M12 3v12M7 11l5 4 5-4M5 21h14" />,
  "alert-triangle": <path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />,
  "cloud-upload": <path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />,
  users: <path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />,
  "help-circle": (
    <path d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  ),
  x: <path d="M6 18L18 6M6 6l12 12" />,
  "chevron-down": <path d="M6 9l6 6 6-6" />,
};

type Props = {
  name: IconName;
  className?: string;
  strokeWidth?: number;
};

export default function Icon({ name, className = "w-[17px] h-[17px]", strokeWidth = 1.8 }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {PATHS[name]}
    </svg>
  );
}
