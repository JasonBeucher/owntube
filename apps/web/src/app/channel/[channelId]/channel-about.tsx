import { IconExternal } from "@/components/ui/icons";
import { formatSubscribersLabel } from "@/lib/video-display";
import { compactRichTextParts, parseRichText } from "@/lib/watch-rich-text";

/** The description with its links made clickable; timestamps stay text. */
function Description({ text }: { text: string }) {
  const parts = compactRichTextParts(parseRichText(text));
  return (
    <p className="max-w-[72ch] text-md leading-relaxed whitespace-pre-line break-words text-fg-2">
      {parts.map((part, index) => {
        const key = `${part.kind}-${index}`;
        if (part.kind === "url") {
          return (
            <a
              key={key}
              href={part.value}
              rel="noreferrer nofollow"
              target="_blank"
              className="text-reason underline-offset-2 hover:underline"
            >
              {part.label ?? part.value}
            </a>
          );
        }
        return <span key={key}>{part.value}</span>;
      })}
    </p>
  );
}

/** What the channel says about itself, and where to find it upstream. */
export function ChannelAbout({
  channelId,
  description,
  subscriberCount,
}: {
  channelId: string;
  description?: string;
  subscriberCount?: number;
}) {
  const subscribers = formatSubscribersLabel(subscriberCount);
  const text = description?.trim();
  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_280px] md:gap-12">
      <section aria-labelledby="channel-about-description">
        <h2
          id="channel-about-description"
          className="mb-3 font-display text-h2 font-bold"
        >
          Description
        </h2>
        {text ? (
          <Description text={text} />
        ) : (
          <p className="text-md text-muted">This channel has no description.</p>
        )}
      </section>
      <section
        aria-labelledby="channel-about-details"
        className="flex flex-col gap-4 self-start rounded-panel bg-surface p-5"
      >
        <h2
          id="channel-about-details"
          className="font-display text-h2 font-bold"
        >
          Details
        </h2>
        {subscribers ? <p className="text-md">{subscribers}</p> : null}
        <a
          href={`https://www.youtube.com/channel/${encodeURIComponent(channelId)}`}
          rel="noreferrer"
          target="_blank"
          className="inline-flex w-fit items-center gap-2 text-md font-semibold text-reason hover:underline"
        >
          Open on YouTube
          <IconExternal size={16} />
        </a>
      </section>
    </div>
  );
}
