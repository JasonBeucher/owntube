import { gradientForChannelId, initialsFromLabel } from "@/lib/channel-avatar";
import { toBrowserChannelAvatarUrl } from "@/lib/channel-avatar-proxy";
import { cn } from "@/lib/utils";

/**
 * A channel's picture through the app's avatar proxy, or its initials on
 * the channel's gradient when it has none. `className` sets the size.
 */
export function ChannelAvatar({
  channelId,
  name,
  avatarUrl,
  loading,
  className,
}: {
  channelId?: string | null;
  name: string;
  avatarUrl?: string | null;
  loading?: "lazy" | "eager";
  className?: string;
}) {
  const src = toBrowserChannelAvatarUrl(avatarUrl);
  if (src) {
    return (
      // biome-ignore lint/performance/noImgElement: channel avatar through the app's avatar proxy.
      <img
        src={src}
        alt=""
        loading={loading}
        className={cn(
          "shrink-0 rounded-full bg-raised object-cover",
          className,
        )}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-extrabold text-white",
        className,
      )}
      style={{ background: gradientForChannelId(channelId ?? name) }}
    >
      {initialsFromLabel(name)}
    </span>
  );
}
