import type { CSSProperties } from "react";

/*
 * Pixel-art sky layer for an .ot-sky-block. Shapes are character maps (one char =
 * one pixel) drawn as merged <rect> runs; colors come from the active sky
 * variant's CSS variables, so the same art works for day, sunset, night, dawn.
 */

const PIXEL_FILLS: Record<string, string> = {
  X: "var(--sky-cloud)",
  S: "var(--sky-cloud-shade)",
  O: "var(--sky-sun)",
  M: "var(--sky-moon)",
};

const CLOUD_LARGE = [
  "..........XXXX..........",
  "......XXXXXXXXXX........",
  "....XXXXXXXXXXXXX.XXX...",
  "..XXXXXXXXXXXXXXXXXXXXX.",
  "XXXXXXXXXXXXXXXXXXXXXXXX",
  "SXXXXXXXXXXXXXXXXXXXXXXS",
  "..SSSSSSSSSSSSSSSSSSSS..",
];

const CLOUD_SMALL = [
  "....XXXXX.......",
  "..XXXXXXXXX.XX..",
  "XXXXXXXXXXXXXXXX",
  "SXXXXXXXXXXXXXXS",
  ".SSSSSSSSSSSSSS.",
];

const SUN = [
  "....OOOO....",
  "..OOOOOOOO..",
  ".OOOOOOOOOO.",
  ".OOOOOOOOOO.",
  "OOOOOOOOOOOO",
  "OOOOOOOOOOOO",
  "OOOOOOOOOOOO",
  "OOOOOOOOOOOO",
  ".OOOOOOOOOO.",
  ".OOOOOOOOOO.",
  "..OOOOOOOO..",
  "....OOOO....",
];

const MOON = [
  "....MMMMM...",
  "..MMMMMM....",
  ".MMMMMM.....",
  ".MMMMM......",
  "MMMMM.......",
  "MMMMM.......",
  "MMMMM.......",
  "MMMMM.......",
  ".MMMMM......",
  ".MMMMMM.....",
  "..MMMMMM....",
  "....MMMMM...",
];

type Cloud = {
  rows: readonly string[];
  /** CSS pixels per art pixel. */
  scale: number;
  top: string;
  durationS: number;
  /** Negative start offset so clouds are spread out on first paint. */
  delayS: number;
};

const CLOUDS: Cloud[] = [
  { rows: CLOUD_LARGE, scale: 6, top: "5%", durationS: 90, delayS: -20 },
  { rows: CLOUD_SMALL, scale: 5, top: "17%", durationS: 70, delayS: -52 },
  { rows: CLOUD_LARGE, scale: 4, top: "34%", durationS: 110, delayS: -85 },
  { rows: CLOUD_SMALL, scale: 7, top: "58%", durationS: 80, delayS: -10 },
  { rows: CLOUD_LARGE, scale: 8, top: "80%", durationS: 130, delayS: -70 },
];

/** Deterministic star field (percent positions) so SSR and client agree. */
const STARS = Array.from({ length: 36 }, (_, index) => ({
  left: (index * 37 + 11) % 100,
  top: (index * 53 + 7) % 64,
  delayS: (index % 6) * 0.7,
}));

function PixelArt({
  rows,
  className,
  style,
}: {
  rows: readonly string[];
  className: string;
  style?: CSSProperties;
}) {
  const width = rows[0]?.length ?? 0;
  const runs: { x: number; y: number; length: number; char: string }[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const char = row[x] ?? ".";
      let end = x + 1;
      while (end < row.length && row[end] === char) end += 1;
      if (char !== ".") runs.push({ x, y, length: end - x, char });
      x = end;
    }
  });
  return (
    <svg
      viewBox={`0 0 ${width} ${rows.length}`}
      shapeRendering="crispEdges"
      className={className}
      style={style}
      aria-hidden
    >
      <title>Sky decoration</title>
      {runs.map((run) => (
        <rect
          key={`${run.x}-${run.y}`}
          x={run.x}
          y={run.y}
          width={run.length}
          height={1}
          fill={PIXEL_FILLS[run.char]}
        />
      ))}
    </svg>
  );
}

export function PixelSky() {
  return (
    <div className="ot-sky" aria-hidden>
      {STARS.map((star) => (
        <span
          key={`${star.left}-${star.top}`}
          className="ot-sky-star"
          style={{
            left: `${star.left}%`,
            top: `${star.top}%`,
            animationDelay: `${star.delayS}s`,
          }}
        />
      ))}
      <PixelArt rows={SUN} className="ot-sky-sun" />
      <PixelArt rows={MOON} className="ot-sky-moon" />
      {CLOUDS.map((cloud) => (
        <PixelArt
          key={cloud.top}
          rows={cloud.rows}
          className="ot-sky-cloud"
          style={{
            top: cloud.top,
            width: (cloud.rows[0]?.length ?? 0) * cloud.scale,
            animationDuration: `${cloud.durationS}s`,
            animationDelay: `${cloud.delayS}s`,
          }}
        />
      ))}
    </div>
  );
}
