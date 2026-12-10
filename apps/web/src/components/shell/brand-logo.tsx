import Link from "next/link";
import { cn } from "@/lib/utils";

/** Square of six sky bands with a stepped pixel play: the owntube mark. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <rect y="0" width="36" height="6" fill="#2f6fde" />
      <rect y="6" width="36" height="6" fill="#3d82ea" />
      <rect y="12" width="36" height="6" fill="#4f95f2" />
      <rect y="18" width="36" height="6" fill="#64a8f7" />
      <rect y="24" width="36" height="6" fill="#7dbcfb" />
      <rect y="30" width="36" height="6" fill="#a6d4fd" />
      <path d="M11 6h3v3h3v3h3v3h3v6h-3v3h-3v3h-3v3h-3z" fill="#ffffff" />
    </svg>
  );
}

export function BrandLogo({
  className,
  markSize = 30,
}: {
  className?: string;
  markSize?: number;
}) {
  return (
    <Link
      href="/"
      aria-label="owntube home"
      className={cn("flex shrink-0 items-center gap-2.5", className)}
    >
      <BrandMark size={markSize} />
      <span className="font-pixel text-2xl leading-none font-semibold">
        owntube
      </span>
    </Link>
  );
}
