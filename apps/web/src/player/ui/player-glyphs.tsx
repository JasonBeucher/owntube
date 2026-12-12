import type { ReactNode, SVGProps } from "react";

/**
 * The player's own glyphs: solid shapes on a 24 grid, drawn heavier than
 * the app's line icons so they stay legible over any picture.
 */
export type GlyphProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  size?: number;
};

function Glyph({
  size = 24,
  children,
  ...props
}: GlyphProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={0}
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

/** Line parts of a glyph: no fill, the glyph's stroke weight. */
const LINE = { fill: "none", strokeWidth: 2.2 } as const;

export const GlyphPlay = (p: GlyphProps) => (
  <Glyph {...p}>
    <path d="M7.5 5.27v13.46a1.1 1.1 0 0 0 1.68.93l10.5-6.73a1.1 1.1 0 0 0 0-1.86L9.18 4.34a1.1 1.1 0 0 0-1.68.93Z" />
  </Glyph>
);

export const GlyphPause = (p: GlyphProps) => (
  <Glyph {...p}>
    <rect x="6" y="5" width="4.2" height="14" rx="1.3" />
    <rect x="13.8" y="5" width="4.2" height="14" rx="1.3" />
  </Glyph>
);

export const GlyphReplay = (p: GlyphProps) => (
  <Glyph {...p}>
    <path {...LINE} d="M5.6 13.2a6.6 6.6 0 1 0 1.9-5.6" />
    <path d="M4.2 4.6v5.2a.8.8 0 0 0 .8.8h5.2a.6.6 0 0 0 .42-1.02L5.22 4.18a.6.6 0 0 0-1.02.42Z" />
  </Glyph>
);

export const GlyphNext = (p: GlyphProps) => (
  <Glyph {...p}>
    <path d="M5.5 6.3v11.4a1 1 0 0 0 1.56.83l8.47-5.7a1 1 0 0 0 0-1.66L7.06 5.47A1 1 0 0 0 5.5 6.3Z" />
    <rect x="16.3" y="5.5" width="2.4" height="13" rx="1.1" />
  </Glyph>
);

function Speaker() {
  return (
    <path d="M3.5 9.6A1.3 1.3 0 0 1 4.8 8.3h2.6l4.15-3.5a.9.9 0 0 1 1.45.7v13a.9.9 0 0 1-1.45.7L7.4 15.7H4.8a1.3 1.3 0 0 1-1.3-1.3Z" />
  );
}

export const GlyphVolumeHigh = (p: GlyphProps) => (
  <Glyph {...p}>
    <Speaker />
    <path {...LINE} d="M16.2 9.2a4 4 0 0 1 0 5.6" />
    <path {...LINE} d="M18.8 6.6a7.6 7.6 0 0 1 0 10.8" />
  </Glyph>
);

export const GlyphVolumeLow = (p: GlyphProps) => (
  <Glyph {...p}>
    <Speaker />
    <path {...LINE} d="M16.2 9.2a4 4 0 0 1 0 5.6" />
  </Glyph>
);

export const GlyphMuted = (p: GlyphProps) => (
  <Glyph {...p}>
    <Speaker />
    <path {...LINE} d="M16.4 9.6l4.8 4.8M21.2 9.6l-4.8 4.8" />
  </Glyph>
);

export const GlyphCaptions = (p: GlyphProps) => (
  <Glyph {...p}>
    <path
      fillRule="evenodd"
      d="M5 4.8h14a2.6 2.6 0 0 1 2.6 2.6v9.2a2.6 2.6 0 0 1-2.6 2.6H5a2.6 2.6 0 0 1-2.6-2.6V7.4A2.6 2.6 0 0 1 5 4.8Zm5.9 5.1a2.6 2.6 0 1 0 0 4.2.9.9 0 0 0-1.06-1.45.8.8 0 1 1 0-1.3.9.9 0 0 0 1.06-1.45Zm6.2 0a2.6 2.6 0 1 0 0 4.2.9.9 0 0 0-1.06-1.45.8.8 0 1 1 0-1.3.9.9 0 0 0 1.06-1.45Z"
    />
  </Glyph>
);

const GEAR_ANGLES = [0, 45, 90, 135] as const;

export const GlyphSettings = (p: GlyphProps) => (
  <Glyph {...p}>
    {GEAR_ANGLES.map((angle) => (
      <g key={angle} transform={`rotate(${angle} 12 12)`}>
        <rect x="10.15" y="2" width="3.7" height="4.2" rx="1" />
        <rect x="10.15" y="17.8" width="3.7" height="4.2" rx="1" />
      </g>
    ))}
    <circle cx="12" cy="12" r="5.15" fill="none" strokeWidth={3.7} />
  </Glyph>
);

export const GlyphMiniPlayer = (p: GlyphProps) => (
  <Glyph {...p}>
    <rect {...LINE} x="3" y="5" width="18" height="14" rx="2.2" />
    <rect x="11.6" y="11.6" width="6.6" height="4.6" rx="1" />
  </Glyph>
);

export const GlyphTheater = (p: GlyphProps) => (
  <Glyph {...p}>
    <rect {...LINE} x="2.4" y="6.4" width="19.2" height="11.2" rx="2.2" />
  </Glyph>
);

export const GlyphDefaultView = (p: GlyphProps) => (
  <Glyph {...p}>
    <rect {...LINE} x="5" y="6.4" width="14" height="11.2" rx="2.2" />
  </Glyph>
);

export const GlyphFullscreen = (p: GlyphProps) => (
  <Glyph {...p}>
    <path
      {...LINE}
      d="M4 9.2V5.6A1.6 1.6 0 0 1 5.6 4h3.6M14.8 4h3.6A1.6 1.6 0 0 1 20 5.6v3.6M20 14.8v3.6a1.6 1.6 0 0 1-1.6 1.6h-3.6M9.2 20H5.6A1.6 1.6 0 0 1 4 18.4v-3.6"
    />
  </Glyph>
);

export const GlyphExitFullscreen = (p: GlyphProps) => (
  <Glyph {...p}>
    <path
      {...LINE}
      d="M9.2 4v3.6a1.6 1.6 0 0 1-1.6 1.6H4M20 9.2h-3.6a1.6 1.6 0 0 1-1.6-1.6V4M14.8 20v-3.6a1.6 1.6 0 0 1 1.6-1.6H20M4 14.8h3.6a1.6 1.6 0 0 1 1.6 1.6V20"
    />
  </Glyph>
);

export const GlyphBack = (p: GlyphProps) => (
  <Glyph {...p}>
    <path {...LINE} strokeWidth={2.6} d="M14.8 5.5 8.3 12l6.5 6.5" />
  </Glyph>
);

export const GlyphMinimize = (p: GlyphProps) => (
  <Glyph {...p}>
    <path {...LINE} strokeWidth={2.6} d="M5.5 9.2 12 15.7l6.5-6.5" />
  </Glyph>
);

export const GlyphChevronRight = (p: GlyphProps) => (
  <Glyph {...p}>
    <path {...LINE} d="M9.5 6.5 15 12l-5.5 5.5" />
  </Glyph>
);

export const GlyphCheck = (p: GlyphProps) => (
  <Glyph {...p}>
    <path {...LINE} strokeWidth={2.4} d="m5.2 12.6 4.3 4.3 9.3-9.6" />
  </Glyph>
);

/** Speed dial, for the playback speed row. */
export const GlyphSpeed = (p: GlyphProps) => (
  <Glyph {...p}>
    <path {...LINE} d="M4.3 16.8a8.4 8.4 0 1 1 15.4 0" />
    <path {...LINE} d="m12 13.4 3.9-4.4" />
    <circle cx="12" cy="13.4" r="1.9" />
  </Glyph>
);

/** Sliders, for the quality row. */
export const GlyphQuality = (p: GlyphProps) => (
  <Glyph {...p}>
    <path
      {...LINE}
      d="M3.8 7h8.4M17.8 7h2.4M3.8 12h2.6M11.6 12h8.6M3.8 17h10.4M19.6 17h.6"
    />
    <circle {...LINE} cx="15" cy="7" r="2.3" />
    <circle {...LINE} cx="9" cy="12" r="2.3" />
    <circle {...LINE} cx="17" cy="17" r="2.3" />
  </Glyph>
);

/** Sound wave, for the audio track row. */
export const GlyphAudioTrack = (p: GlyphProps) => (
  <Glyph {...p}>
    <rect x="3.2" y="10" width="2.4" height="4" rx="1.2" />
    <rect x="7.4" y="6.5" width="2.4" height="11" rx="1.2" />
    <rect x="11.6" y="3.5" width="2.4" height="17" rx="1.2" />
    <rect x="15.8" y="7.5" width="2.4" height="9" rx="1.2" />
    <rect x="20" y="10.5" width="2.4" height="3" rx="1.2" />
  </Glyph>
);

/** Window lifted off the page, for picture in picture. */
export const GlyphPictureInPicture = (p: GlyphProps) => (
  <Glyph {...p}>
    <path
      {...LINE}
      d="M20.4 10.4V7.2A2.2 2.2 0 0 0 18.2 5H5.8a2.2 2.2 0 0 0-2.2 2.2v9.6A2.2 2.2 0 0 0 5.8 19h3.4"
    />
    <rect x="12" y="12.6" width="9.6" height="7" rx="1.4" />
  </Glyph>
);

/** One arrow of the seek and speed indicators; three run in a row. */
export const GlyphArrow = (p: GlyphProps) => (
  <Glyph {...p}>
    <path d="M7 5.6v12.8a1 1 0 0 0 1.55.83l9.6-6.4a1 1 0 0 0 0-1.66l-9.6-6.4A1 1 0 0 0 7 5.6Z" />
  </Glyph>
);
