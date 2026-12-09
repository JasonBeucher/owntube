import { MaterialCommunityIcons } from "@expo/vector-icons";
import { VideoView } from "expo-video";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  api,
  errorMessage,
  type UnifiedVideo,
  type VideoDetail,
} from "@/lib/api";
import { formatViews } from "@/lib/format";
import { useRemoteKeys } from "@/lib/remote";
import { buildStreamOptions, type StreamOption } from "@/lib/streams";
import { useLayer, useNavigation, useOverlay } from "@/navigation";
import { CommentsSheet } from "@/player/panels";
import { usePlayback } from "@/player/use-playback";
import { useVideoActions } from "@/player/use-video-actions";
import { useWatchHistory } from "@/player/use-watch-history";
import { colors, font, radius, space } from "@/theme";
import { IconButton, type PressableRef } from "@/ui/Button";
import { Avatar } from "@/ui/cards";
import { EmptyState, ErrorState, Loading } from "@/ui/states";
import { toast } from "@/ui/toast";
import { useVideoMenu } from "@/ui/video-menu";

const PAGE_SIZE = 20;
const PREFETCH_MARGIN = 4;

/** Shorts tab: the endless personalized feed. */
export function ShortsTab() {
  return <ShortsPlayer startIndex={0} />;
}

/**
 * Vertical shorts pager. Up/Down on the video changes clip, OK pauses, Right
 * reaches the actions. Opened from a shelf it starts with that shelf's clips
 * and then continues with the feed.
 */
export function ShortsPlayer({
  initialVideos,
  startIndex,
}: {
  initialVideos?: UnifiedVideo[];
  startIndex: number;
}) {
  const layer = useLayer();
  const navigation = useNavigation();
  const overlay = useOverlay();
  const openMenu = useVideoMenu();
  const [videos, setVideos] = useState<UnifiedVideo[]>(initialVideos ?? []);
  const [index, setIndex] = useState(startIndex);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedLoading, setFeedLoading] = useState(!initialVideos);
  const [detail, setDetail] = useState<VideoDetail | null>(null);
  const [clipError, setClipError] = useState<string | null>(null);
  const [clipAttempt, setClipAttempt] = useState(0);
  // A retry skips the server's detail cache and its expired stream URLs.
  const refreshClipRef = useRef(false);
  // Stream options of the clip on screen; a failing one falls back to the next.
  const streamRef = useRef<{ options: StreamOption[]; index: number } | null>(
    null,
  );
  const cursorRef = useRef<string | undefined>(undefined);
  const loadingRef = useRef(false);
  const exhaustedRef = useRef(false);
  const seenRef = useRef(new Set<string>());
  const stageFocusedRef = useRef(false);
  const countRef = useRef(videos.length);
  countRef.current = videos.length;
  const stageRef = useRef<PressableRef>(null);
  // The stage only exists once the first page is in and the spinner is gone.
  const stageReady = !feedLoading && videos.length > 0;

  // The feed loads after the tab took focus, when nothing was focusable yet:
  // hand focus to the clip once it exists, so the remote isn't left in the rail.
  useEffect(() => {
    if (!stageReady || !layer.active) return;
    const timer = setTimeout(() => stageRef.current?.requestTVFocus(), 0);
    return () => clearTimeout(timer);
  }, [stageReady, layer.active]);

  const playback = usePlayback({
    onError: () => {
      const stream = streamRef.current;
      if (!stream) return;
      const next = stream.options[stream.index + 1];
      if (next) {
        stream.index += 1;
        playback.load(next, { loop: true, autoplay: true });
        return;
      }
      streamRef.current = null;
      setClipError("This short couldn't be played.");
    },
  });
  const current = videos[index];

  const loadMore = useCallback(() => {
    if (loadingRef.current || exhaustedRef.current) return;
    loadingRef.current = true;
    api.shorts.feed
      .query({
        limit: PAGE_SIZE,
        purpose: "feed",
        cursor: cursorRef.current,
        excludeVideoIds: [...seenRef.current].slice(-200),
      })
      .then((page) => {
        cursorRef.current = page.nextCursor;
        if (!page.nextCursor) exhaustedRef.current = true;
        setVideos((previous) => {
          const known = new Set(previous.map((video) => video.videoId));
          return [
            ...previous,
            ...page.videos.filter((video) => !known.has(video.videoId)),
          ];
        });
        setFeedError(null);
      })
      .catch((error: unknown) => {
        const message = errorMessage(error);
        setFeedError(message);
        if (countRef.current > 0) toast(message);
      })
      .finally(() => {
        loadingRef.current = false;
        setFeedLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!initialVideos) loadMore();
  }, [initialVideos, loadMore]);

  useEffect(() => {
    if (videos.length > 0 && index >= videos.length - PREFETCH_MARGIN)
      loadMore();
  }, [index, videos.length, loadMore]);

  // Load the current clip, and tell the server it was seen so the feed moves on.
  const { load, pause, play } = playback;
  // biome-ignore lint/correctness/useExhaustiveDependencies: clipAttempt forces a retry
  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    const refresh = refreshClipRef.current;
    refreshClipRef.current = false;
    // The previous clip must not keep playing under the spinner.
    pause();
    streamRef.current = null;
    setDetail(null);
    setClipError(null);
    api.video.detail
      .query({ videoId: current.videoId, refresh: refresh || undefined })
      .then((result) => {
        if (cancelled) return;
        const options = buildStreamOptions(result);
        const option = options[0];
        if (!option) {
          setClipError("This short has no playable stream.");
          return;
        }
        streamRef.current = { options, index: 0 };
        setDetail(result);
        load(option, { loop: true, autoplay: true });
      })
      .catch((error: unknown) => {
        if (!cancelled) setClipError(errorMessage(error));
      });
    if (!seenRef.current.has(current.videoId)) {
      seenRef.current.add(current.videoId);
      if (current.channelId) {
        api.shorts.markSeen
          .mutate({ videoId: current.videoId, channelId: current.channelId })
          .catch(() => undefined);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [current, clipAttempt, load, pause]);

  // Never keep playing behind another page or a different tab.
  useEffect(() => {
    if (!layer.onTop) pause();
    else if (detail) play();
  }, [layer.onTop, detail, pause, play]);

  const historyVideo = useMemo(
    () =>
      detail
        ? {
            videoId: detail.videoId,
            channelId: detail.channelId,
            title: detail.title,
            channelName: detail.channelName,
            durationSeconds: detail.durationSeconds,
          }
        : null,
    [detail],
  );
  useWatchHistory({
    video: historyVideo,
    timeRef: playback.timeRef,
    playing: playback.playing,
    isShort: true,
  });

  const actions = useVideoActions(
    current
      ? {
          videoId: current.videoId,
          channelId: current.channelId ?? detail?.channelId,
          title: current.title,
          channelName: current.channelName ?? detail?.channelName,
        }
      : null,
  );

  const activeRef = useRef(layer.active);
  activeRef.current = layer.active;
  const indexRef = useRef(index);
  indexRef.current = index;
  useRemoteKeys((key) => {
    if (!activeRef.current || !stageFocusedRef.current) return;
    if (key === "down") {
      // On the last clip, Down asks for more (again, after a failure).
      if (indexRef.current >= countRef.current - 1) loadMore();
      setIndex((value) => Math.min(countRef.current - 1, value + 1));
    } else if (key === "up") {
      setIndex((value) => Math.max(0, value - 1));
    }
  });

  if (feedLoading) return <Loading label="Loading Shorts" />;
  if (feedError && videos.length === 0) {
    return <ErrorState message={feedError} onRetry={loadMore} />;
  }
  if (!current) {
    return (
      <EmptyState
        icon="lightning-bolt-outline"
        title="No Shorts right now"
        action={{
          label: "Try again",
          onPress: () => {
            exhaustedRef.current = false;
            loadMore();
          },
        }}
      />
    );
  }

  const channelId = current.channelId ?? detail?.channelId;
  const channelName = current.channelName ?? detail?.channelName;

  return (
    <View style={styles.screen}>
      <View style={styles.info}>
        <Text style={styles.counter}>
          {index + 1} / {videos.length}
        </Text>
        <Text style={styles.title} numberOfLines={4}>
          {current.title}
        </Text>
        {channelName ? (
          <View style={styles.channelRow}>
            <Avatar
              uri={detail?.channelAvatarUrl ?? current.channelAvatarUrl}
              name={channelName}
              size={32}
            />
            <Text style={styles.channel} numberOfLines={1}>
              {channelName}
            </Text>
          </View>
        ) : null}
        {detail?.viewCount ? (
          <Text style={styles.views}>{formatViews(detail.viewCount)}</Text>
        ) : null}
        <View style={styles.hints}>
          <Hint icon="chevron-up" label="Previous" />
          <Hint icon="chevron-down" label="Next" />
        </View>
        {feedError && index === videos.length - 1 ? (
          <Text style={styles.meta}>
            Couldn't load more Shorts. Press Down to try again.
          </Text>
        ) : null}
      </View>

      <Pressable
        ref={stageRef}
        onFocus={() => {
          stageFocusedRef.current = true;
        }}
        onBlur={() => {
          stageFocusedRef.current = false;
        }}
        onPress={
          clipError
            ? () => {
                refreshClipRef.current = true;
                setClipAttempt((value) => value + 1);
              }
            : playback.toggle
        }
        style={({ focused }) => [styles.stage, focused && styles.stageFocused]}
      >
        <VideoView
          style={StyleSheet.absoluteFill}
          player={playback.player}
          contentFit="cover"
          nativeControls={false}
        />
        {clipError ? (
          <View style={styles.stageMessage}>
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={40}
              color={colors.textMuted}
            />
            <Text style={styles.meta}>{clipError}</Text>
            <Text style={styles.meta}>Press OK to try again.</Text>
          </View>
        ) : !detail || playback.status === "loading" ? (
          <View style={styles.stageMessage}>
            <ActivityIndicator size="large" color={colors.brand} />
          </View>
        ) : !playback.playing ? (
          <View style={styles.stageMessage}>
            <MaterialCommunityIcons name="play" size={64} color={colors.text} />
          </View>
        ) : null}
      </Pressable>

      <View style={styles.actions}>
        <IconButton
          icon={actions.like ? "thumb-up" : "thumb-up-outline"}
          label="Like"
          active={actions.like}
          onPress={() => actions.toggle("like")}
        />
        <IconButton
          icon={actions.dislike ? "thumb-down" : "thumb-down-outline"}
          label="Dislike"
          active={actions.dislike}
          onPress={() => actions.toggle("dislike")}
        />
        <IconButton
          icon="comment-text-outline"
          label="Comments"
          onPress={() =>
            overlay.show(
              <CommentsSheet videoId={current.videoId} title={current.title} />,
            )
          }
        />
        {channelId ? (
          <IconButton
            icon={actions.subscribed ? "bell-check" : "bell-plus-outline"}
            label={actions.subscribed ? "Subscribed" : "Subscribe"}
            active={actions.subscribed === true}
            onPress={actions.toggleSubscription}
          />
        ) : null}
        {channelId ? (
          <IconButton
            icon="account-box-outline"
            label="Go to channel"
            onPress={() =>
              navigation.push({ name: "channel", channelId, channelName })
            }
          />
        ) : null}
        <IconButton
          icon="dots-horizontal"
          label="More"
          onPress={() => openMenu({ ...current, channelId, channelName })}
        />
      </View>
    </View>
  );
}

function Hint({
  icon,
  label,
}: {
  icon: "chevron-up" | "chevron-down";
  label: string;
}) {
  return (
    <View style={styles.hint}>
      <MaterialCommunityIcons name={icon} size={18} color={colors.textDim} />
      <Text style={styles.hintText}>{label}</Text>
    </View>
  );
}

const STAGE_HEIGHT = 480;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xxl,
  },
  info: { width: 240, gap: space.sm },
  counter: { color: colors.textDim, fontSize: font.sm, fontFamily: font.mono },
  title: { color: colors.text, fontSize: font.xl, fontWeight: "800" },
  channelRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  channel: {
    color: colors.text,
    fontSize: font.md,
    fontWeight: "600",
    flexShrink: 1,
  },
  meta: { color: colors.textMuted, fontSize: font.md, textAlign: "center" },
  views: { color: colors.textMuted, fontSize: font.md },
  hints: { marginTop: space.xl, gap: space.xs },
  hint: { flexDirection: "row", alignItems: "center", gap: space.xs },
  hintText: { color: colors.textDim, fontSize: font.sm },
  stage: {
    width: (STAGE_HEIGHT * 9) / 16,
    height: STAGE_HEIGHT,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.black,
    borderWidth: 3,
    borderColor: "transparent",
  },
  stageFocused: { borderColor: colors.focus },
  stageMessage: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    padding: space.lg,
  },
  actions: { gap: space.xs },
});
