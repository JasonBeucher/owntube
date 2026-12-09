import { MaterialCommunityIcons } from "@expo/vector-icons";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { LinearGradient } from "expo-linear-gradient";
import { VideoView } from "expo-video";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  FlatList,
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
import { captionAt } from "@/lib/captions";
import { formatSpeed } from "@/lib/format";
import { playFromUpNext } from "@/lib/play-queue";
import { PLAYBACK_SPEEDS, updatePrefs, usePrefs } from "@/lib/prefs";
import { useQuery } from "@/lib/query";
import { useRemoteKeys } from "@/lib/remote";
import { resumeStart } from "@/lib/resume";
import {
  buildStreamOptions,
  pickInitialOption,
  type QualityPreference,
  type StreamOption,
} from "@/lib/streams";
import {
  useBackInterceptor,
  useLayer,
  useNavigation,
  useOverlay,
} from "@/navigation";
import {
  ProgressBar,
  type ProgressBarHandle,
  type Segment,
} from "@/player/ProgressBar";
import {
  ChaptersSheet,
  CommentsSheet,
  DescriptionSheet,
} from "@/player/panels";
import { findTrack, useCaptionCues } from "@/player/use-captions";
import { usePlayback } from "@/player/use-playback";
import { useVideoActions } from "@/player/use-video-actions";
import { useWatchHistory } from "@/player/use-watch-history";
import { colors, font, layout, radius, space } from "@/theme";
import { Button, IconButton, type PressableRef } from "@/ui/Button";
import { VideoCard } from "@/ui/cards";
import { type MenuItem, MenuSheet } from "@/ui/Sheet";
import { toast } from "@/ui/toast";
import { FriendPicker, PlaylistPicker, watchLaterItem } from "@/ui/video-menu";

const HIDE_CONTROLS_MS = 3000;
const UP_NEXT_SECONDS = 8;

const SEGMENT_LABELS: Record<string, string> = {
  sponsor: "sponsor",
  selfpromo: "self-promotion",
  interaction: "interaction reminder",
  intro: "intro",
  outro: "outro",
  preview: "preview",
  hook: "hook",
  filler: "filler",
};

type SponsorSegment = Segment & { category: string };

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      detail: VideoDetail;
      options: StreamOption[];
      optionIndex: number;
      startAt: number;
    };

type PendingFocus = { target: "play" | "scrubber"; nudge?: 1 | -1 };

type Upstream = "piped" | "invidious";

/**
 * Full-screen player. Controls hide while playing; any key brings them back.
 * Back hides the controls first, then leaves. Never a dead end: loading and
 * error states always offer focusable actions.
 */
export function WatchScreen({
  queue,
  startIndex,
  queueTitle,
}: {
  queue: UnifiedVideo[];
  startIndex: number;
  queueTitle?: string;
}) {
  const layer = useLayer();
  const navigation = useNavigation();
  const overlay = useOverlay();
  const prefs = usePrefs();
  const settings = useQuery(() => api.settings.get.query(), [], ["settings"]);

  const [playlist, setPlaylist] = useState(queue);
  const [index, setIndex] = useState(startIndex);
  const current = playlist[index] as UnifiedVideo;
  const [preferUpstream, setPreferUpstream] = useState<Upstream>();
  const [attempt, setAttempt] = useState(0);
  // Retries and upstream switches skip the server's few-minute detail cache,
  // which would hand back the same expired stream URLs.
  const refreshNextLoadRef = useRef(false);
  const [lastUpstream, setLastUpstream] = useState<Upstream>();
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [controlsVisible, setControlsVisible] = useState(true);
  const [pendingFocus, setPendingFocus] = useState<PendingFocus | null>({
    target: "play",
  });
  const [scrubbing, setScrubbing] = useState(false);
  const [shelfOpen, setShelfOpen] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [poke, setPoke] = useState(0);
  const [captionLanguage, setCaptionLanguage] = useState(
    prefs.captionsLanguage,
  );
  const [segments, setSegments] = useState<SponsorSegment[]>([]);
  const skippedRef = useRef(new Set<number>());

  const catcherRef = useRef<PressableRef>(null);
  const catcherFocusedRef = useRef(false);
  const playRef = useRef<PressableRef>(null);
  const skipRef = useRef<PressableRef>(null);
  const progressRef = useRef<ProgressBarHandle>(null);

  const detail = load.status === "ready" ? load.detail : null;
  const videoId = current.videoId;

  const loadRef = useRef(load);
  loadRef.current = load;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const nextVideoRef = useRef<UnifiedVideo | undefined>(undefined);
  const playback = usePlayback({
    onEnded: () => {
      // A stream that ends while the next video loads is not this one.
      if (loadRef.current.status !== "ready") return;
      setControlsVisible(true);
      // With nothing next, an invisible countdown would only swallow Back.
      setCountdown(
        prefsRef.current.autoplay && nextVideoRef.current
          ? UP_NEXT_SECONDS
          : null,
      );
    },
    onError: () => {
      const state = loadRef.current;
      if (state.status !== "ready") return;
      // Fall back to the next stream (e.g. split HD → muxed) at the same spot.
      if (state.optionIndex < state.options.length - 1) {
        setLoad({
          ...state,
          optionIndex: state.optionIndex + 1,
          startAt: playback.timeRef.current,
        });
      } else {
        setLoad({
          status: "error",
          message: "This video's streams couldn't be played.",
        });
      }
    },
  });

  // Trust the player once the stream has been ready; upstream flags lag
  // behind, and buffering must not bring them back.
  const isLive = detail ? (playback.isLive ?? Boolean(detail.isLive)) : false;

  // Detail + resume position for the current video.
  const qualityPreference = (settings.data?.defaultPlaybackQuality ??
    "1080p") as QualityPreference;
  const settingsReady = !settings.loading;
  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt forces a retry
  useEffect(() => {
    if (!settingsReady) return;
    let cancelled = false;
    const refresh = refreshNextLoadRef.current;
    refreshNextLoadRef.current = false;
    setLoad({ status: "loading" });
    setCountdown(null);
    setSegments([]);
    skippedRef.current = new Set();
    Promise.all([
      api.video.detail.query({
        videoId,
        preferUpstream,
        refresh: refresh || undefined,
      }),
      api.history.resumePositions
        .query({ videoIds: [videoId] })
        .catch(() => []),
    ])
      .then(([result, positions]) => {
        if (cancelled) return;
        if (result.sourceUsed !== "cache") setLastUpstream(result.sourceUsed);
        const options = buildStreamOptions(result);
        if (options.length === 0) {
          setLoad({
            status: "error",
            message: "No playable stream for this video.",
          });
          return;
        }
        const entry = positions[0];
        setLoad({
          status: "ready",
          detail: result,
          options,
          optionIndex: pickInitialOption(options, qualityPreference),
          startAt: result.isLive ? 0 : resumeStart(entry),
        });
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setLoad({ status: "error", message: errorMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [videoId, preferUpstream, attempt, settingsReady]);

  // (Re)load the stream whenever the chosen option changes.
  const { load: loadStream, setRate, pause, seekTo, toggle } = playback;

  // The previous video must not keep playing (and end, starting Up next)
  // under the spinner or behind the error screen.
  useEffect(() => {
    if (load.status !== "ready") pause();
  }, [load.status, pause]);
  useEffect(() => {
    if (load.status !== "ready") return;
    const option = load.options[load.optionIndex];
    if (!option) return;
    loadStream(option, { startAt: load.startAt, autoplay: true });
    setRate(prefsRef.current.playbackSpeed);
  }, [load, loadStream, setRate]);

  // Covered by another page: stop the sound. Menus over the player don't
  // count — playback carries on under the settings sheet.
  useEffect(() => {
    if (!layer.onTop) pause();
  }, [layer.onTop, pause]);

  // The screen may sleep while paused or covered by another page.
  useEffect(() => {
    if (!playback.playing || !layer.onTop) return;
    const tag = `watch-${layer.key}`;
    activateKeepAwakeAsync(tag).catch(() => undefined);
    return () => {
      deactivateKeepAwake(tag).catch(() => undefined);
    };
  }, [playback.playing, layer.onTop, layer.key]);

  // SponsorBlock segments, per the user's server-side settings.
  const sponsorEnabled = settings.data?.sponsorBlockEnabled ?? false;
  const autoSkip = settings.data?.sponsorBlockAutoSkip ?? true;
  const categories = settings.data?.sponsorBlockCategories;
  useEffect(() => {
    if (!detail || !sponsorEnabled || !categories?.length || detail.isLive)
      return;
    let cancelled = false;
    api.sponsorblock.segments
      .query({
        videoId: detail.videoId,
        categories,
        durationSeconds: detail.durationSeconds || undefined,
      })
      .then((result) => {
        if (!cancelled) setSegments(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [detail, sponsorEnabled, categories]);

  const activeSegment = segments.find(
    (segment) =>
      playback.currentTime >= segment.startSeconds &&
      playback.currentTime < segment.endSeconds - 0.5,
  );
  useEffect(() => {
    if (!activeSegment || !autoSkip) return;
    if (skippedRef.current.has(activeSegment.startSeconds)) return;
    skippedRef.current.add(activeSegment.startSeconds);
    seekTo(activeSegment.endSeconds);
    toast(`Skipped ${SEGMENT_LABELS[activeSegment.category] ?? "segment"}`);
  }, [activeSegment, autoSkip, seekTo]);
  const showSkipButton = Boolean(activeSegment && !autoSkip);
  useEffect(() => {
    if (showSkipButton && !controlsVisible) {
      setTimeout(() => skipRef.current?.requestTVFocus(), 0);
    }
  }, [showSkipButton, controlsVisible]);

  // Related videos feed Up next once the queue runs out.
  const related = useQuery(
    () => api.video.related.query({ videoId }),
    [videoId],
  );
  const upNextList = useMemo(() => {
    const inQueue = new Set(playlist.map((video) => video.videoId));
    return [
      ...playlist.slice(index + 1),
      ...(related.data?.videos ?? []).filter(
        (video) => !inQueue.has(video.videoId),
      ),
    ];
  }, [playlist, index, related.data]);
  const nextVideo = upNextList[0];
  nextVideoRef.current = nextVideo;

  const playNext = useCallback(() => {
    setCountdown(null);
    if (!nextVideo) return;
    if (!playlist[index + 1]) setPlaylist((list) => [...list, nextVideo]);
    setIndex((value) => value + 1);
  }, [nextVideo, playlist, index]);

  const playPrevious = () => {
    if (playback.timeRef.current > 5 || index === 0) {
      seekTo(0);
      return;
    }
    setIndex((value) => value - 1);
  };

  const playFromShelf = (video: UnifiedVideo) => {
    setShelfOpen(false);
    const next = playFromUpNext(playlist, index, video);
    setPlaylist(next.playlist);
    setIndex(next.index);
    setPendingFocus({ target: "play" });
  };

  // The countdown card holds focus; once it closes, focus goes to Play
  // rather than the invisible catcher.
  const closeCountdown = useCallback(() => {
    setCountdown(null);
    setPendingFocus({ target: "play" });
  }, []);

  // Paused while a menu covers the player, so it never ends under it.
  useEffect(() => {
    if (countdown === null || !layer.active) return;
    if (countdown <= 0) {
      closeCountdown();
      playNext();
      return;
    }
    const timer = setTimeout(
      () => setCountdown((value) => (value ?? 1) - 1),
      1000,
    );
    return () => clearTimeout(timer);
  }, [countdown, playNext, closeCountdown, layer.active]);

  // History + recommender signal.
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
  const durationRef = useRef(0);
  durationRef.current = playback.duration;
  useWatchHistory({
    video: historyVideo,
    timeRef: playback.timeRef,
    durationRef,
    playing: playback.playing,
    isLive,
  });

  const actions = useVideoActions(
    detail
      ? {
          videoId: detail.videoId,
          channelId: detail.channelId,
          title: detail.title,
          channelName: detail.channelName,
        }
      : null,
  );

  // Captions drawn by the app (see lib/captions.ts).
  const tracks = detail?.captions ?? [];
  const track = findTrack(tracks, captionLanguage);
  const cues = useCaptionCues(track);
  const caption = cues.length > 0 ? captionAt(cues, playback.currentTime) : "";

  // Controls: reveal, auto-hide, and where focus lands.
  const reveal = useCallback((focus: PendingFocus) => {
    setControlsVisible(true);
    setPendingFocus(focus);
  }, []);

  useEffect(() => {
    if (!controlsVisible || !pendingFocus || !layer.active) return;
    const timer = setTimeout(() => {
      if (pendingFocus.target === "scrubber") {
        progressRef.current?.focus();
        if (pendingFocus.nudge) progressRef.current?.nudge(pendingFocus.nudge);
      } else {
        playRef.current?.requestTVFocus();
      }
      setPendingFocus(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [controlsVisible, pendingFocus, layer.active]);

  const hideControls = useCallback(() => {
    setControlsVisible(false);
    setShelfOpen(false);
  }, []);

  // Hidden controls must not keep focus (an invisible seek bar would eat the
  // arrows), so focus goes back to the catcher once they're hidden.
  useEffect(() => {
    if (!controlsVisible && layer.active) catcherRef.current?.requestTVFocus();
  }, [controlsVisible, layer.active]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: poke restarts the timer on key presses
  useEffect(() => {
    if (
      !controlsVisible ||
      !playback.playing ||
      scrubbing ||
      countdown !== null
    )
      return;
    if (!layer.active) return;
    const timer = setTimeout(hideControls, HIDE_CONTROLS_MS);
    return () => clearTimeout(timer);
  }, [
    controlsVisible,
    playback.playing,
    scrubbing,
    countdown,
    layer.active,
    poke,
    hideControls,
  ]);

  const latest = useRef({
    controlsVisible,
    active: layer.active,
    isLive,
  });
  latest.current = {
    controlsVisible,
    active: layer.active,
    isLive,
  };
  useRemoteKeys((key) => {
    const state = latest.current;
    if (!state.active) return;
    switch (key) {
      case "playPause":
        toggle();
        reveal({ target: "play" });
        return;
      case "fastForward":
      case "rewind":
        if (!state.isLive) {
          seekTo(playback.timeRef.current + (key === "fastForward" ? 10 : -10));
        }
        return;
    }
    // The catcher is a full-screen target with no neighbours: from it, the
    // arrows always open the controls and move focus onto them.
    if (state.controlsVisible && !catcherFocusedRef.current) {
      setPoke((value) => value + 1);
      return;
    }
    if (
      key === "left" ||
      key === "right" ||
      key === "longLeft" ||
      key === "longRight"
    ) {
      // A held arrow keeps seeking: its repeats reach the focused seek bar.
      reveal(
        state.isLive
          ? { target: "play" }
          : {
              target: "scrubber",
              nudge: key === "right" || key === "longRight" ? 1 : -1,
            },
      );
    } else if (key === "up" || key === "down") {
      reveal({ target: "play" });
    }
  });

  useBackInterceptor(() => {
    // The error screen has neither controls nor countdown: Back leaves.
    if (load.status === "error") return false;
    if (countdown !== null) {
      closeCountdown();
      return true;
    }
    if (shelfOpen) {
      setShelfOpen(false);
      playRef.current?.requestTVFocus();
      return true;
    }
    if (controlsVisible && playback.playing) {
      hideControls();
      return true;
    }
    return false;
  });

  const showSheet = (node: ReactNode) => overlay.show(node);

  const openCaptions = () => {
    const items: MenuItem[] = [
      {
        id: "off",
        label: "Off",
        selected: !track,
        onSelect: () => {
          setCaptionLanguage(null);
          updatePrefs({ captionsLanguage: null });
        },
      },
      ...tracks.map((item) => ({
        // Upstreams list several tracks under one label (manual and auto).
        id: item.url,
        label: item.label,
        selected: track?.url === item.url,
        onSelect: () => {
          setCaptionLanguage(item.languageCode);
          updatePrefs({ captionsLanguage: item.languageCode });
        },
      })),
    ];
    showSheet(<MenuSheet title="Captions" items={items} />);
  };

  const openQuality = () => {
    if (load.status !== "ready") return;
    showSheet(
      <MenuSheet
        title="Quality"
        items={load.options.map((option, optionIndex) => ({
          label: option.label,
          detail:
            option.kind === "split"
              ? "HD"
              : option.kind === "auto"
                ? "Adaptive"
                : undefined,
          selected: optionIndex === load.optionIndex,
          onSelect: () =>
            setLoad({
              ...load,
              optionIndex,
              startAt: playback.timeRef.current,
            }),
        }))}
      />,
    );
  };

  const openSpeed = () =>
    showSheet(
      <MenuSheet
        title="Playback speed"
        items={PLAYBACK_SPEEDS.map((speed) => ({
          label: formatSpeed(speed),
          selected: speed === prefs.playbackSpeed,
          onSelect: () => {
            setRate(speed);
            updatePrefs({ playbackSpeed: speed });
          },
        }))}
      />,
    );

  const openSettings = () => {
    const option =
      load.status === "ready" ? load.options[load.optionIndex] : undefined;
    showSheet(
      <MenuSheet
        title="Settings"
        items={[
          {
            label: "Quality",
            icon: "high-definition-box",
            detail: option?.label,
            onSelect: openQuality,
          },
          {
            label: "Playback speed",
            icon: "speedometer",
            detail: formatSpeed(prefs.playbackSpeed),
            onSelect: openSpeed,
          },
          {
            label: "Captions",
            icon: "closed-caption-outline",
            detail: track ? track.label : tracks.length ? "Off" : "None",
            onSelect: openCaptions,
          },
          {
            label: "Autoplay next video",
            icon: "play-circle-outline",
            detail: prefs.autoplay ? "On" : "Off",
            onSelect: () => {
              updatePrefs({ autoplay: !prefs.autoplay });
              toast(prefs.autoplay ? "Autoplay off" : "Autoplay on");
            },
          },
        ]}
      />,
    );
  };

  const openMore = () => {
    if (!detail) return;
    const video: UnifiedVideo = {
      videoId: detail.videoId,
      title: detail.title,
      channelId: detail.channelId,
      channelName: detail.channelName,
      thumbnailUrl: detail.thumbnailUrl,
      durationSeconds: detail.durationSeconds,
    };
    const items: MenuItem[] = [
      {
        label: actions.like ? "Remove like" : "Like",
        icon: actions.like ? "thumb-up" : "thumb-up-outline",
        onSelect: () => actions.toggle("like"),
      },
      {
        label: actions.dislike ? "Remove dislike" : "Dislike",
        icon: actions.dislike ? "thumb-down" : "thumb-down-outline",
        onSelect: () => actions.toggle("dislike"),
      },
      watchLaterItem(actions.save, () => actions.toggle("save")),
      {
        label: "Description",
        icon: "information-outline",
        onSelect: () => showSheet(<DescriptionSheet detail={detail} />),
      },
      {
        label: "Comments",
        icon: "comment-text-outline",
        onSelect: () =>
          showSheet(
            <CommentsSheet videoId={detail.videoId} title={detail.title} />,
          ),
      },
    ];
    if (detail.chapters?.length) {
      items.push({
        label: "Chapters",
        icon: "format-list-numbered",
        onSelect: () =>
          showSheet(
            <ChaptersSheet
              chapters={detail.chapters ?? []}
              currentTime={playback.timeRef.current}
              onSeek={seekTo}
            />,
          ),
      });
    }
    items.push(
      {
        label: "Add to playlist",
        icon: "playlist-plus",
        onSelect: () => showSheet(<PlaylistPicker video={video} />),
      },
      {
        label: "Share with a friend",
        icon: "share-variant-outline",
        onSelect: () => showSheet(<FriendPicker video={video} />),
      },
    );
    if (detail.channelId) {
      items.push({
        label: actions.subscribed ? "Unsubscribe" : "Subscribe",
        icon: actions.subscribed ? "bell-check" : "bell-plus-outline",
        onSelect: actions.toggleSubscription,
      });
      items.push({
        label: "Go to channel",
        icon: "account-box-outline",
        onSelect: () =>
          navigation.push({
            name: "channel",
            channelId: detail.channelId as string,
            channelName: detail.channelName,
          }),
      });
    }
    showSheet(
      <MenuSheet
        title={detail.title}
        subtitle={detail.channelName}
        items={items}
      />,
    );
  };

  if (load.status === "error") {
    const otherUpstream: Upstream =
      (preferUpstream ?? lastUpstream) === "invidious" ? "piped" : "invidious";
    return (
      <View style={styles.center}>
        <MaterialCommunityIcons
          name="alert-circle-outline"
          size={48}
          color={colors.textMuted}
        />
        <Text style={styles.errorTitle}>Can't play this video</Text>
        <Text style={styles.errorMessage}>{load.message}</Text>
        <View style={styles.errorActions}>
          <Button
            label="Try again"
            icon="refresh"
            variant="primary"
            hasTVPreferredFocus
            onPress={() => {
              refreshNextLoadRef.current = true;
              setAttempt((value) => value + 1);
            }}
          />
          <Button
            label={`Try ${otherUpstream === "invidious" ? "Invidious" : "Piped"}`}
            icon="swap-horizontal"
            onPress={() => {
              refreshNextLoadRef.current = true;
              setPreferUpstream(otherUpstream);
            }}
          />
          {nextVideo ? (
            <Button label="Next video" icon="skip-next" onPress={playNext} />
          ) : null}
          <Button label="Back" icon="arrow-left" onPress={navigation.pop} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <VideoView
        style={StyleSheet.absoluteFill}
        player={playback.player}
        contentFit="contain"
        nativeControls={false}
      />

      {/* Holds focus while the controls are hidden; OK toggles playback. */}
      <Pressable
        ref={catcherRef}
        onFocus={() => {
          catcherFocusedRef.current = true;
        }}
        onBlur={() => {
          catcherFocusedRef.current = false;
        }}
        style={StyleSheet.absoluteFill}
        onPress={() => {
          toggle();
          reveal({ target: "play" });
        }}
      />

      {load.status === "loading" || playback.status === "loading" ? (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : null}

      {caption ? (
        <View
          style={[styles.captionWrap, { bottom: controlsVisible ? 170 : 36 }]}
          pointerEvents="none"
        >
          <Text style={styles.caption}>{caption}</Text>
        </View>
      ) : null}

      {showSkipButton && activeSegment ? (
        <View style={styles.skipWrap}>
          <Button
            pressableRef={skipRef}
            label={`Skip ${SEGMENT_LABELS[activeSegment.category] ?? "segment"}`}
            icon="debug-step-over"
            variant="primary"
            onPress={() => seekTo(activeSegment.endSeconds)}
          />
        </View>
      ) : null}

      <View style={[styles.controls, !controlsVisible && styles.hidden]}>
        <LinearGradient
          colors={[
            colors.playerScrimClear,
            colors.playerScrimSoft,
            colors.scrim,
          ]}
          locations={[0, 0.4, 1]}
          style={styles.scrim}
          pointerEvents="none"
        />

        {countdown !== null && nextVideo ? (
          <View style={styles.upNextCard}>
            <Text style={styles.upNextLabel}>Up next in {countdown}</Text>
            <Text style={styles.upNextTitle} numberOfLines={2}>
              {nextVideo.title}
            </Text>
            <View style={styles.row}>
              <Button
                label="Play now"
                icon="play"
                variant="primary"
                // Not while a menu is open over the player: it keeps focus.
                hasTVPreferredFocus={layer.active}
                onPress={() => {
                  closeCountdown();
                  playNext();
                }}
              />
              <Button label="Cancel" onPress={closeCountdown} />
            </View>
          </View>
        ) : null}

        {!shelfOpen ? (
          <View style={styles.info}>
            {queueTitle && playlist.length > 1 ? (
              <Text style={styles.queue}>
                {queueTitle} • {index + 1} / {playlist.length}
              </Text>
            ) : null}
            <View style={styles.headingRow}>
              <Text style={styles.title} numberOfLines={1}>
                {detail?.title ?? current.title}
              </Text>
              {isLive ? <Text style={styles.live}>LIVE</Text> : null}
            </View>
          </View>
        ) : null}

        {!shelfOpen && detail && !isLive ? (
          <ProgressBar
            ref={progressRef}
            currentTime={playback.currentTime}
            duration={playback.duration || detail.durationSeconds || 0}
            chapters={detail.chapters}
            segments={sponsorEnabled ? segments : []}
            storyboard={detail.storyboard}
            onSeek={seekTo}
            onScrubbingChange={setScrubbing}
          />
        ) : null}

        <View style={styles.buttons}>
          <View style={styles.row}>
            <IconButton
              icon="skip-previous"
              label="Previous"
              onPress={playPrevious}
              onFocus={() => setShelfOpen(false)}
            />
            <IconButton
              pressableRef={playRef}
              icon={playback.playing ? "pause" : "play"}
              label={playback.playing ? "Pause" : "Play"}
              onPress={() => {
                setCountdown(null);
                toggle();
              }}
              onFocus={() => setShelfOpen(false)}
            />
            <IconButton
              icon="skip-next"
              label="Next"
              disabled={!nextVideo}
              onPress={playNext}
              onFocus={() => setShelfOpen(false)}
            />
          </View>
          <View style={styles.row}>
            <IconButton
              icon="playlist-play"
              label="Up next"
              disabled={upNextList.length === 0}
              onPress={() => setShelfOpen((open) => !open)}
            />
            {tracks.length > 0 ? (
              <IconButton
                icon={track ? "closed-caption" : "closed-caption-outline"}
                label="Captions"
                active={Boolean(track)}
                onPress={openCaptions}
                onFocus={() => setShelfOpen(false)}
              />
            ) : null}
            <IconButton
              icon="cog-outline"
              label="Settings"
              onPress={openSettings}
              onFocus={() => setShelfOpen(false)}
            />
            <IconButton
              icon="dots-horizontal"
              label="More"
              onPress={openMore}
              onFocus={() => setShelfOpen(false)}
            />
          </View>
        </View>

        {controlsVisible && shelfOpen && upNextList.length > 0 ? (
          <View style={styles.shelf}>
            <Text style={styles.shelfTitle}>
              {playlist.length > index + 1 ? "Up next in queue" : "Up next"}
            </Text>
            <FlatList
              // Android detaches off-screen rows by default, and detached views
              // can't take D-pad focus: moving onto them would only scroll.
              removeClippedSubviews={false}
              horizontal
              data={upNextList.slice(0, 20)}
              keyExtractor={(video) => video.videoId}
              renderItem={({ item }) => (
                <VideoCard
                  video={item}
                  onPress={() => playFromShelf(item)}
                  onFocus={() => setShelfOpen(true)}
                />
              )}
              ItemSeparatorComponent={ShelfGap}
              showsHorizontalScrollIndicator={false}
              initialNumToRender={4}
              maxToRenderPerBatch={2}
              windowSize={3}
              contentContainerStyle={styles.shelfContent}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function ShelfGap() {
  return <View style={{ width: layout.gap }} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.black },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: space.md,
    backgroundColor: "transparent",
  },
  errorTitle: { color: colors.text, fontSize: font.xl, fontWeight: "800" },
  errorMessage: {
    color: colors.textMuted,
    fontSize: font.md,
    maxWidth: 560,
    textAlign: "center",
  },
  errorActions: { flexDirection: "row", gap: space.md, marginTop: space.md },
  hidden: { display: "none" },
  controls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: layout.screenPadding + space.lg,
    paddingBottom: space.md,
    gap: space.xs,
  },
  scrim: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    top: -48,
  },
  info: { gap: space.xs },
  queue: { color: colors.brand, fontSize: font.sm, fontWeight: "700" },
  title: {
    color: colors.text,
    flex: 1,
    fontSize: font.lg,
    fontWeight: "800",
    lineHeight: 22,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  live: {
    color: colors.onBrand,
    backgroundColor: colors.brand,
    fontSize: font.xs,
    fontWeight: "800",
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    overflow: "hidden",
  },
  buttons: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  shelf: { gap: space.xs },
  shelfTitle: { color: colors.textMuted, fontSize: font.md, fontWeight: "700" },
  shelfContent: { paddingVertical: space.sm, paddingHorizontal: space.xs },
  upNextCard: {
    alignSelf: "flex-end",
    width: 360,
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.backgroundRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  upNextLabel: {
    color: colors.textMuted,
    fontSize: font.sm,
    fontWeight: "700",
  },
  upNextTitle: { color: colors.text, fontSize: font.lg, fontWeight: "700" },
  captionWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  caption: {
    color: colors.text,
    fontSize: font.xl,
    textAlign: "center",
    backgroundColor: "hsla(0, 0%, 0%, 0.75)",
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
    overflow: "hidden",
    maxWidth: 760,
  },
  skipWrap: {
    position: "absolute",
    right: layout.screenPadding,
    top: layout.screenPadding,
  },
});
