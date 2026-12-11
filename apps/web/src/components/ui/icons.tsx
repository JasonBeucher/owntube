import type { ReactNode, SVGProps } from "react";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  size?: number;
};

function StrokeIcon({
  size = 20,
  strokeWidth = 2,
  children,
  ...props
}: IconProps & { children: ReactNode }) {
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
      {...props}
    >
      {children}
    </svg>
  );
}

function FillIcon({
  size = 20,
  children,
  ...props
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export const IconPlay = (p: IconProps) => (
  <FillIcon {...p}>
    <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" />
  </FillIcon>
);
export const IconPause = (p: IconProps) => (
  <FillIcon {...p}>
    <rect x="6" y="4.5" width="4" height="15" rx="1" />
    <rect x="14" y="4.5" width="4" height="15" rx="1" />
  </FillIcon>
);
export const IconReplay = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <path d="M3 4v5h5" />
  </StrokeIcon>
);
export const IconBack10 = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 12a8 8 0 1 0 2.4-5.7" />
    <path d="M4 4v4h4" />
    <text
      x="12"
      y="15.5"
      fontSize="8"
      fontWeight="700"
      textAnchor="middle"
      fill="currentColor"
      stroke="none"
    >
      10
    </text>
  </StrokeIcon>
);
export const IconForward10 = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M20 12a8 8 0 1 1-2.4-5.7" />
    <path d="M20 4v4h-4" />
    <text
      x="12"
      y="15.5"
      fontSize="8"
      fontWeight="700"
      textAnchor="middle"
      fill="currentColor"
      stroke="none"
    >
      10
    </text>
  </StrokeIcon>
);
export const IconNext = (p: IconProps) => (
  <FillIcon {...p}>
    <path d="M5 5.5v13a1 1 0 0 0 1.55.83L16 13v5.5h2v-13h-2V11L6.55 4.67A1 1 0 0 0 5 5.5Z" />
  </FillIcon>
);
export const IconVolume = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z" />
    <path d="M16 9a4 4 0 0 1 0 6" />
    <path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" />
  </StrokeIcon>
);
export const IconVolumeLow = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z" />
    <path d="M16 9a4 4 0 0 1 0 6" />
  </StrokeIcon>
);
export const IconMuted = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z" />
    <path d="M16 9.5l5 5M21 9.5l-5 5" />
  </StrokeIcon>
);
export const IconFullscreen = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </StrokeIcon>
);
export const IconExitFullscreen = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
  </StrokeIcon>
);
export const IconExpand = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
  </StrokeIcon>
);
export const IconTheater = (p: IconProps) => (
  <StrokeIcon {...p}>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
  </StrokeIcon>
);
export const IconPip = (p: IconProps) => (
  <StrokeIcon {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor" />
  </StrokeIcon>
);
export const IconCaptions = (p: IconProps) => (
  <StrokeIcon {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M10.5 10.5a2 2 0 1 0 0 3M16.5 10.5a2 2 0 1 0 0 3" />
  </StrokeIcon>
);
export const IconSettings = (p: IconProps) => (
  <StrokeIcon {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </StrokeIcon>
);
export const IconPlus = (p: IconProps) => (
  <StrokeIcon strokeWidth={2.5} {...p}>
    <path d="M12 5v14M5 12h14" />
  </StrokeIcon>
);
export const IconCheck = (p: IconProps) => (
  <StrokeIcon strokeWidth={2.5} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </StrokeIcon>
);
export const IconClose = (p: IconProps) => (
  <StrokeIcon strokeWidth={2.5} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </StrokeIcon>
);
export const IconMinus = (p: IconProps) => (
  <StrokeIcon strokeWidth={2.5} {...p}>
    <path d="M5 12h14" />
  </StrokeIcon>
);
export const IconSearch = (p: IconProps) => (
  <StrokeIcon {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </StrokeIcon>
);
export const IconClock = (p: IconProps) => (
  <StrokeIcon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </StrokeIcon>
);
export const IconChevronLeft = (p: IconProps) => (
  <StrokeIcon strokeWidth={2.5} {...p}>
    <path d="M15 5l-7 7 7 7" />
  </StrokeIcon>
);
export const IconChevronRight = (p: IconProps) => (
  <StrokeIcon strokeWidth={2.5} {...p}>
    <path d="M9 5l7 7-7 7" />
  </StrokeIcon>
);
export const IconChevronDown = (p: IconProps) => (
  <StrokeIcon strokeWidth={2.5} {...p}>
    <path d="M6 9l6 6 6-6" />
  </StrokeIcon>
);
export const IconChevronUp = (p: IconProps) => (
  <StrokeIcon strokeWidth={2.5} {...p}>
    <path d="M6 15l6-6 6 6" />
  </StrokeIcon>
);
export const IconMore = (p: IconProps) => (
  <FillIcon {...p}>
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </FillIcon>
);
export const IconHome = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />
  </StrokeIcon>
);
export const IconHomeFilled = (p: IconProps) => (
  <FillIcon {...p}>
    <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />
  </FillIcon>
);
export const IconSubscriptions = (p: IconProps) => (
  <StrokeIcon {...p}>
    <rect x="3" y="7" width="18" height="13" rx="2" />
    <path d="M7 3.5h10" />
    <path d="M10.5 11v5l4-2.5z" fill="currentColor" />
  </StrokeIcon>
);
export const IconShorts = (p: IconProps) => (
  <StrokeIcon {...p}>
    <rect x="7" y="3" width="10" height="18" rx="2" />
    <path d="M11 10v4l3-2z" fill="currentColor" />
  </StrokeIcon>
);
export const IconUser = (p: IconProps) => (
  <StrokeIcon {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
  </StrokeIcon>
);
export const IconLibrary = (p: IconProps) => (
  <StrokeIcon {...p}>
    <rect x="3" y="4" width="13" height="13" rx="2" />
    <path d="M20 8v11a2 2 0 0 1-2 2H7" />
    <path d="M8 8.5v4l3.5-2z" fill="currentColor" />
  </StrokeIcon>
);
export const IconThumbUp = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M7 10v10H4V10z" />
    <path d="M7 10l4-7a2 2 0 0 1 2.9 2.2L13 9h5.3a2 2 0 0 1 2 2.4l-1.5 7A2 2 0 0 1 16.8 20H7" />
  </StrokeIcon>
);
export const IconThumbDown = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M17 14V4h3v10z" />
    <path d="M17 14l-4 7a2 2 0 0 1-2.9-2.2L11 15H5.7a2 2 0 0 1-2-2.4l1.5-7A2 2 0 0 1 7.2 4H17" />
  </StrokeIcon>
);
export const IconShare = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M14 4l7 7-7 7" />
    <path d="M21 11h-9a8 8 0 0 0-8 8" />
  </StrokeIcon>
);
export const IconPlaylistAdd = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 6h12M4 11h12M4 16h7M17 14v6M14 17h6" />
  </StrokeIcon>
);
export const IconQueue = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 6h16M4 11h16M4 16h9" />
    <path d="M16 15v5l4-2.5z" fill="currentColor" />
  </StrokeIcon>
);
export const IconBlock = (p: IconProps) => (
  <StrokeIcon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M5.6 5.6l12.8 12.8" />
  </StrokeIcon>
);
export const IconTrash = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
  </StrokeIcon>
);
export const IconLogout = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" />
    <path d="M10 8l-4 4 4 4M6 12h10" />
  </StrokeIcon>
);
export const IconSun = (p: IconProps) => (
  <StrokeIcon {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </StrokeIcon>
);
export const IconMoon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </StrokeIcon>
);
export const IconTv = (p: IconProps) => (
  <StrokeIcon {...p}>
    <rect x="2.5" y="5" width="19" height="12.5" rx="2" />
    <path d="M8 21h8" />
  </StrokeIcon>
);
export const IconLive = (p: IconProps) => (
  <FillIcon {...p}>
    <circle cx="12" cy="12" r="5" />
  </FillIcon>
);
export const IconWarning = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M12 4l9 16H3z" />
    <path d="M12 10v4M12 17.5v.5" />
  </StrokeIcon>
);
export const IconExternal = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M14 4h6v6M20 4l-9 9" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </StrokeIcon>
);
export const IconEye = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </StrokeIcon>
);
export const IconEyeOff = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.3 7.3C3.9 9 2.5 12 2.5 12S6 18.5 12 18.5c1.7 0 3.2-.5 4.5-1.2" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    <path d="M3 3l18 18" />
  </StrokeIcon>
);
