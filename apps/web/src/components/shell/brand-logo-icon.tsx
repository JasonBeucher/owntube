import { cn } from "@/lib/utils";

type BrandLogoIconProps = {
  size?: number;
  className?: string;
};

const SKY_BANDS = [
  "var(--sky-1)",
  "var(--sky-2)",
  "var(--sky-3)",
  "var(--sky-4)",
  "var(--sky-5)",
  "var(--sky-6)",
];

/**
 * owntube mark: a square of six sky bands with a stepped pixel play. Bands
 * follow the active sky variant; static exports live in public/logo-*.svg.
 */
export function BrandLogoIcon({ size = 36, className }: BrandLogoIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      shapeRendering="crispEdges"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <title>owntube</title>
      {SKY_BANDS.map((fill, index) => (
        <rect key={fill} y={index * 6} width="36" height="6" fill={fill} />
      ))}
      <path d="M11 6h3v3h3v3h3v3h3v6h-3v3h-3v3h-3v3h-3z" fill="#fff" />
    </svg>
  );
}
