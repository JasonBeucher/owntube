import type { RichTextPart } from "@/lib/watch-rich-text";
import { SeekLink } from "@/player/ui/seek-link";

/**
 * Description or comment text: links open in a new tab, timestamps seek the
 * player in place.
 */
export function RichText({
  parts,
  videoId,
}: {
  parts: RichTextPart[];
  videoId: string;
}) {
  return (
    <>
      {parts.map((part, index) => {
        const key = `${part.kind}-${index}`;
        if (part.kind === "url") {
          return (
            <a
              key={key}
              href={part.value}
              rel="noreferrer nofollow"
              target="_blank"
              className="break-words text-reason underline-offset-2 hover:underline"
            >
              {part.label ?? part.value}
            </a>
          );
        }
        if (part.kind === "time") {
          return (
            <SeekLink
              key={key}
              videoId={videoId}
              seconds={part.seconds}
              className="font-semibold text-reason tabular-nums hover:underline"
            >
              {part.value}
            </SeekLink>
          );
        }
        return <span key={key}>{part.value}</span>;
      })}
    </>
  );
}
