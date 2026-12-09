import {
  type ComponentRef,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { VideoDetail } from "@/lib/api";
import { formatDuration } from "@/lib/format";
import { useRemoteKeys } from "@/lib/remote";
import { colors, font, radius, space } from "@/theme";

type Storyboard = NonNullable<VideoDetail["storyboard"]>;
type Chapter = NonNullable<VideoDetail["chapters"]>[number];
export type Segment = { startSeconds: number; endSeconds: number };

/** Scrubbing commits after the remote has been idle this long. */
const COMMIT_DELAY_MS = 700;
/** Presses closer than this count as one held-down scrub. */
const REPEAT_WINDOW_MS = 400;
const PREVIEW_WIDTH = 192;

export type ProgressBarHandle = {
  focus: () => void;
  /** Starts a scrub step from outside (arrow pressed while controls hidden). */
  nudge: (direction: 1 | -1) => void;
};

type Props = {
  currentTime: number;
  duration: number;
  chapters?: Chapter[];
  segments?: Segment[];
  storyboard?: Storyboard;
  onSeek: (seconds: number) => void;
  onFocus?: () => void;
  /** Scrubbing in progress: the player keeps its controls up meanwhile. */
  onScrubbingChange?: (scrubbing: boolean) => void;
};

/**
 * Seek bar. While focused, Left/Right move a preview position (storyboard
 * frame above the bar) that speeds up when held, and the seek happens once
 * the remote goes quiet or OK is pressed — so a long jump is one seek, not
 * twenty stalls.
 */
export const ProgressBar = forwardRef<ProgressBarHandle, Props>(
  function ProgressBar(
    {
      currentTime,
      duration,
      chapters = [],
      segments = [],
      storyboard,
      onSeek,
      onFocus,
      onScrubbingChange,
    },
    ref,
  ) {
    const pressableRef = useRef<ComponentRef<typeof Pressable>>(null);
    const [focused, setFocused] = useState(false);
    const [scrubTime, setScrubTime] = useState<number | null>(null);
    const [barWidth, setBarWidth] = useState(0);
    const focusedRef = useRef(false);
    const scrubRef = useRef<number | null>(null);
    const repeatRef = useRef({ at: 0, count: 0 });
    const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const latest = useRef({ currentTime, duration, onSeek, onScrubbingChange });
    latest.current = { currentTime, duration, onSeek, onScrubbingChange };

    const commit = () => {
      if (commitTimer.current) clearTimeout(commitTimer.current);
      const target = scrubRef.current;
      scrubRef.current = null;
      setScrubTime(null);
      latest.current.onScrubbingChange?.(false);
      if (target !== null) latest.current.onSeek(target);
    };

    const step = (direction: 1 | -1) => {
      const { duration: total, currentTime: now } = latest.current;
      if (total <= 0) return;
      const at = Date.now();
      const repeat = repeatRef.current;
      repeat.count = at - repeat.at < REPEAT_WINDOW_MS ? repeat.count + 1 : 0;
      repeat.at = at;
      const size = repeat.count < 4 ? 10 : repeat.count < 12 ? 30 : 60;
      const base = scrubRef.current ?? now;
      const next = Math.min(total, Math.max(0, base + direction * size));
      if (scrubRef.current === null) latest.current.onScrubbingChange?.(true);
      scrubRef.current = next;
      setScrubTime(next);
      if (commitTimer.current) clearTimeout(commitTimer.current);
      commitTimer.current = setTimeout(commit, COMMIT_DELAY_MS);
    };

    useImperativeHandle(ref, () => ({
      focus: () => pressableRef.current?.requestTVFocus(),
      nudge: step,
    }));

    useEffect(
      () => () => {
        if (commitTimer.current) clearTimeout(commitTimer.current);
        // Removed mid-scrub (Up next opened, stream turned out live): the
        // player must not keep its controls up waiting for this commit.
        if (scrubRef.current !== null) {
          latest.current.onScrubbingChange?.(false);
        }
      },
      [],
    );

    useRemoteKeys((key) => {
      if (!focusedRef.current) return;
      if (key === "right" || key === "longRight") step(1);
      if (key === "left" || key === "longLeft") step(-1);
    });

    const shown = scrubTime ?? currentTime;
    const percent = (seconds: number) =>
      duration > 0
        ? `${Math.min(100, Math.max(0, (seconds / duration) * 100))}%`
        : "0%";
    const chapter = [...chapters]
      .reverse()
      .find((item) => item.startSeconds <= shown);

    return (
      <View>
        {scrubTime !== null ? (
          <View
            style={[
              styles.preview,
              {
                // Centred on the target, but kept inside the bar at both ends.
                left: Math.min(
                  Math.max(0, barWidth - PREVIEW_WIDTH),
                  Math.max(
                    0,
                    (duration > 0 ? (scrubTime / duration) * barWidth : 0) -
                      PREVIEW_WIDTH / 2,
                  ),
                ),
              },
            ]}
            pointerEvents="none"
          >
            {storyboard ? (
              <StoryboardFrame storyboard={storyboard} time={scrubTime} />
            ) : null}
            <Text style={styles.previewTime}>{formatDuration(scrubTime)}</Text>
          </View>
        ) : null}
        <Pressable
          ref={pressableRef}
          onFocus={() => {
            focusedRef.current = true;
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            focusedRef.current = false;
            setFocused(false);
            if (scrubRef.current !== null) commit();
          }}
          onPress={commit}
          onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
          style={styles.hitArea}
        >
          <View style={[styles.track, focused && styles.trackFocused]}>
            <View
              style={[styles.played, { width: percent(shown) as `${number}%` }]}
            />
            {segments.map((segment) => (
              <View
                key={`${segment.startSeconds}`}
                style={[
                  styles.segment,
                  {
                    left: percent(segment.startSeconds) as `${number}%`,
                    width: percent(
                      segment.endSeconds - segment.startSeconds,
                    ) as `${number}%`,
                  },
                ]}
              />
            ))}
            {chapters
              .filter((item) => item.startSeconds > 0)
              .map((item) => (
                <View
                  key={`${item.startSeconds}-${item.title}`}
                  style={[
                    styles.tick,
                    { left: percent(item.startSeconds) as `${number}%` },
                  ]}
                />
              ))}
            {focused ? (
              <View
                style={[styles.knob, { left: percent(shown) as `${number}%` }]}
              />
            ) : null}
          </View>
        </Pressable>
        <View style={styles.times}>
          <Text style={styles.time}>
            {formatDuration(shown)} / {formatDuration(duration)}
          </Text>
          {chapter ? (
            <Text style={styles.chapter} numberOfLines={1}>
              • {chapter.title}
            </Text>
          ) : null}
        </View>
      </View>
    );
  },
);

/** One storyboard tile, cut out of its sprite sheet by offsetting the image. */
function StoryboardFrame({
  storyboard,
  time,
}: {
  storyboard: Storyboard;
  time: number;
}) {
  const intervalSeconds = Math.max(1, storyboard.intervalMs / 1000);
  const index = Math.min(
    storyboard.count - 1,
    Math.floor(time / intervalSeconds),
  );
  const perSheet = Math.max(1, storyboard.columns * storyboard.rows);
  const sheet = Math.min(
    storyboard.storyboardCount - 1,
    Math.floor(index / perSheet),
  );
  const inSheet = index % perSheet;
  const column = inSheet % storyboard.columns;
  const row = Math.floor(inSheet / storyboard.columns);
  const scale = PREVIEW_WIDTH / storyboard.thumbWidth;
  return (
    <View
      style={[
        styles.frame,
        { width: PREVIEW_WIDTH, height: storyboard.thumbHeight * scale },
      ]}
    >
      <Image
        source={{ uri: storyboard.templateUrl.replace(/\$M/g, String(sheet)) }}
        style={{
          position: "absolute",
          width: storyboard.columns * storyboard.thumbWidth * scale,
          height: storyboard.rows * storyboard.thumbHeight * scale,
          left: -column * storyboard.thumbWidth * scale,
          top: -row * storyboard.thumbHeight * scale,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: { paddingVertical: space.sm },
  track: {
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: "hsla(0, 0%, 100%, 0.25)",
  },
  trackFocused: { height: 8 },
  played: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.brand,
  },
  segment: {
    position: "absolute",
    top: 0,
    bottom: 0,
    backgroundColor: "hsl(48, 96%, 53%)",
  },
  tick: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: colors.black,
  },
  knob: {
    position: "absolute",
    top: -6,
    width: 20,
    height: 20,
    marginLeft: -10,
    borderRadius: 10,
    backgroundColor: colors.focus,
  },
  times: { flexDirection: "row", gap: space.sm, alignItems: "center" },
  time: { color: colors.text, fontSize: font.md, fontFamily: font.mono },
  chapter: { color: colors.textMuted, fontSize: font.md, flexShrink: 1 },
  preview: {
    position: "absolute",
    bottom: 34,
    width: PREVIEW_WIDTH,
    alignItems: "center",
    gap: space.xs,
  },
  frame: {
    overflow: "hidden",
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.focus,
    backgroundColor: colors.black,
  },
  previewTime: {
    color: colors.text,
    fontSize: font.lg,
    fontWeight: "700",
    fontFamily: font.mono,
    textShadowColor: colors.black,
    textShadowRadius: 6,
  },
});
