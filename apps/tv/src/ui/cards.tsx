import { MaterialCommunityIcons } from "@expo/vector-icons";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { UnifiedVideo } from "@/lib/api";
import { formatDuration, initialOf, videoMetaLine } from "@/lib/format";
import {
  clearLongPressTarget,
  pressUnlessLongPressed,
  setLongPressTarget,
} from "@/lib/remote";
import { fallbackThumbnail, videoThumbnail } from "@/lib/thumbnails";
import { colors, font, layout, radius, space } from "@/theme";
import type { IconName } from "@/ui/Button";

type CardHandlers = {
  onPress: () => void;
  /** Long-press OK opens the card's menu (YouTube TV convention). */
  onLongPress?: () => void;
  onFocus?: () => void;
  hasTVPreferredFocus?: boolean;
};

/**
 * Press/focus wiring shared by every card: registers the card as the
 * long-press target while focused (see lib/remote.ts) with a stable handler,
 * so blurring always unregisters exactly what focusing registered.
 */
function useCardPress({ onPress, onLongPress, onFocus }: CardHandlers) {
  const longPressRef = useRef(onLongPress);
  longPressRef.current = onLongPress;
  const longPress = useCallback(() => longPressRef.current?.(), []);
  useEffect(() => () => clearLongPressTarget(longPress), [longPress]);
  return {
    onPress: pressUnlessLongPressed(onPress),
    onFocus: () => {
      setLongPressTarget(longPressRef.current ? longPress : null);
      onFocus?.();
    },
    onBlur: () => clearLongPressTarget(longPress),
  };
}

export function VideoCard({
  video,
  progress,
  watched,
  onPress,
  onLongPress,
  onFocus,
  hasTVPreferredFocus,
}: CardHandlers & {
  video: UnifiedVideo;
  /** 0..1 resume fraction drawn along the thumbnail bottom. */
  progress?: number | null;
  watched?: boolean;
}) {
  const press = useCardPress({ onPress, onLongPress, onFocus });
  const badge = video.isUpcoming
    ? "UPCOMING"
    : video.isLive
      ? "LIVE"
      : video.durationSeconds
        ? formatDuration(video.durationSeconds)
        : null;
  const meta = videoMetaLine(video);

  return (
    <Pressable
      {...press}
      hasTVPreferredFocus={hasTVPreferredFocus}
      style={({ focused }) => [styles.card, focused && styles.cardFocused]}
    >
      {({ focused }) => (
        <>
          <View
            style={[
              styles.thumbFrame,
              focused && styles.thumbFrameFocused,
              watched && !focused && styles.watched,
            ]}
          >
            <Thumbnail video={video} />
            {badge ? (
              <Text
                style={[
                  styles.badge,
                  (video.isLive || video.isUpcoming) && styles.badgeLive,
                ]}
              >
                {badge}
              </Text>
            ) : null}
            {progress ? (
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.round(progress * 100)}%` },
                  ]}
                />
              </View>
            ) : null}
          </View>
          <Text
            style={[styles.title, focused && styles.titleFocused]}
            numberOfLines={2}
          >
            {video.title}
          </Text>
          {video.channelName ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {video.channelName}
            </Text>
          ) : null}
          {meta ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

/** Vertical 9:16 card for Shorts shelves. */
export function ShortCard({
  video,
  onPress,
  onLongPress,
  onFocus,
  hasTVPreferredFocus,
}: CardHandlers & { video: UnifiedVideo }) {
  const press = useCardPress({ onPress, onLongPress, onFocus });
  return (
    <Pressable
      {...press}
      hasTVPreferredFocus={hasTVPreferredFocus}
      style={({ focused }) => [styles.shortCard, focused && styles.cardFocused]}
    >
      {({ focused }) => (
        <>
          <View
            style={[styles.shortFrame, focused && styles.thumbFrameFocused]}
          >
            <Thumbnail video={video} />
          </View>
          <Text
            style={[styles.title, focused && styles.titleFocused]}
            numberOfLines={2}
          >
            {video.title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const Thumbnail = memo(function Thumbnail({ video }: { video: UnifiedVideo }) {
  const primary = videoThumbnail(video);
  const [uri, setUri] = useState(primary);
  // Cards are recycled by the list: follow the video, not the first one.
  useEffect(() => setUri(primary), [primary]);
  return (
    <Image
      source={{ uri }}
      onError={() => setUri(fallbackThumbnail(video.videoId))}
      style={styles.thumb}
      resizeMode="cover"
      resizeMethod="resize"
      fadeDuration={0}
    />
  );
});

export const Avatar = memo(function Avatar({
  uri,
  name,
  size,
}: {
  uri?: string | null;
  name?: string;
  size: number;
}) {
  // Avatar proxies are flaky; a broken image falls back to the initial.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (uri && uri !== failedUri) {
    return (
      <Image
        source={{ uri }}
        onError={() => setFailedUri(uri)}
        style={[styles.avatar, shape]}
        resizeMethod="resize"
        fadeDuration={0}
      />
    );
  }
  return (
    <View style={[styles.avatar, styles.avatarFallback, shape]}>
      <Text style={[styles.avatarInitial, { fontSize: size * 0.42 }]}>
        {initialOf(name)}
      </Text>
    </View>
  );
});

export function ChannelCard({
  name,
  avatarUrl,
  icon,
  detail,
  onPress,
  onLongPress,
  onFocus,
  hasTVPreferredFocus,
}: CardHandlers & {
  name: string;
  avatarUrl?: string | null;
  /** Action cards ("All channels") show an icon instead of an avatar. */
  icon?: IconName;
  detail?: string | null;
}) {
  const press = useCardPress({ onPress, onLongPress, onFocus });
  return (
    <Pressable
      {...press}
      hasTVPreferredFocus={hasTVPreferredFocus}
      style={({ focused }) => [
        styles.channelCard,
        focused && styles.cardFocused,
      ]}
    >
      {({ focused }) => (
        <>
          <View
            style={[styles.avatarRing, focused && styles.avatarRingFocused]}
          >
            {icon ? (
              <View
                style={[
                  styles.avatar,
                  styles.avatarFallback,
                  styles.iconAvatar,
                ]}
              >
                <MaterialCommunityIcons
                  name={icon}
                  size={36}
                  color={colors.text}
                />
              </View>
            ) : (
              <Avatar uri={avatarUrl} name={name} size={84} />
            )}
          </View>
          <Text
            style={[styles.channelName, focused && styles.titleFocused]}
            numberOfLines={2}
          >
            {name}
          </Text>
          {detail ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

/** Icon tile used for "See all", library entry points and shelf actions. */
export function TileCard({
  icon,
  label,
  detail,
  badge,
  onPress,
  onFocus,
  hasTVPreferredFocus,
}: CardHandlers & {
  icon: IconName;
  label: string;
  detail?: string;
  badge?: number;
}) {
  const press = useCardPress({ onPress, onFocus });
  return (
    <Pressable
      {...press}
      hasTVPreferredFocus={hasTVPreferredFocus}
      style={({ focused }) => [styles.card, focused && styles.cardFocused]}
    >
      {({ focused }) => (
        <>
          <View
            style={[
              styles.thumbFrame,
              styles.tile,
              focused && styles.tileFocused,
            ]}
          >
            <MaterialCommunityIcons
              name={icon}
              size={40}
              color={focused ? colors.onFocus : colors.text}
            />
            {badge ? <Text style={styles.tileBadge}>{badge}</Text> : null}
          </View>
          <Text
            style={[styles.title, focused && styles.titleFocused]}
            numberOfLines={1}
          >
            {label}
          </Text>
          {detail ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

const FOCUS_RING = 3;

const styles = StyleSheet.create({
  card: { width: layout.cardWidth, gap: 3 },
  cardFocused: { transform: [{ scale: 1.06 }] },
  thumbFrame: {
    width: layout.cardWidth,
    height: layout.cardThumbHeight,
    marginBottom: space.xs,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: FOCUS_RING,
    borderColor: "transparent",
  },
  thumbFrameFocused: { borderColor: colors.focus },
  watched: { opacity: 0.5 },
  thumb: { width: "100%", height: "100%" },
  badge: {
    position: "absolute",
    right: 5,
    bottom: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.badge,
    color: colors.text,
    fontSize: font.xs,
    fontWeight: "700",
    fontFamily: font.mono,
  },
  badgeLive: { backgroundColor: colors.brand, fontFamily: undefined },
  progressTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    backgroundColor: colors.badge,
  },
  progressFill: { height: "100%", backgroundColor: colors.brand },
  title: {
    color: colors.textMuted,
    fontSize: font.md,
    fontWeight: "600",
    lineHeight: 18,
  },
  titleFocused: { color: colors.text },
  subtitle: { color: colors.textDim, fontSize: font.sm },
  shortCard: { width: layout.shortCardWidth, gap: 3 },
  shortFrame: {
    width: layout.shortCardWidth,
    height: layout.shortCardThumbHeight,
    marginBottom: space.xs,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: FOCUS_RING,
    borderColor: "transparent",
  },
  avatar: { backgroundColor: colors.surfaceStrong },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  avatarInitial: { color: colors.text, fontWeight: "800" },
  iconAvatar: { width: 84, height: 84, borderRadius: 42 },
  channelCard: {
    width: layout.channelCardWidth,
    alignItems: "center",
    gap: space.xs,
  },
  avatarRing: {
    padding: 3,
    borderRadius: 999,
    borderWidth: FOCUS_RING,
    borderColor: "transparent",
  },
  avatarRingFocused: { borderColor: colors.focus },
  channelName: {
    color: colors.textMuted,
    fontSize: font.md,
    fontWeight: "600",
    textAlign: "center",
  },
  tile: { alignItems: "center", justifyContent: "center" },
  tileFocused: { backgroundColor: colors.focus, borderColor: colors.focus },
  tileBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    minWidth: 24,
    paddingHorizontal: 6,
    borderRadius: 12,
    overflow: "hidden",
    textAlign: "center",
    backgroundColor: colors.brand,
    color: colors.onBrand,
    fontSize: font.sm,
    fontWeight: "800",
  },
});
