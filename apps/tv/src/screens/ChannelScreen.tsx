import { useMemo, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { api, type UnifiedVideo } from "@/lib/api";
import {
  resolveChannelPublicationDates,
  sortChannelVideos,
} from "@/lib/channel-publication";
import { formatSubscribers } from "@/lib/format";
import { usePaged } from "@/lib/query";
import { useResumeMap } from "@/lib/resume";
import { playVideo, useNavigation } from "@/navigation";
import { useVideoActions } from "@/player/use-video-actions";
import { colors, font, layout, radius, space } from "@/theme";
import { Button } from "@/ui/Button";
import { Avatar } from "@/ui/cards";
import { ShelfList } from "@/ui/shelves";
import { EmptyState, ErrorState, Loading } from "@/ui/states";
import { useVideoMenu } from "@/ui/video-menu";
import { chunkShelves, videoShelf } from "@/ui/video-shelf";

type Tab = "videos" | "shorts" | "about";
type Meta = {
  name?: string;
  description?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  subscriberCount?: number;
};

const SHELF_SIZE = 12;

export function ChannelScreen({
  channelId,
  channelName,
}: {
  channelId: string;
  channelName?: string;
}) {
  const navigation = useNavigation();
  const openMenu = useVideoMenu();
  const [tab, setTab] = useState<Tab>("videos");
  const [meta, setMeta] = useState<Meta>({ name: channelName });
  const contentTab = tab === "shorts" ? "shorts" : "videos";

  const page = usePaged<UnifiedVideo, string>(
    (continuation) =>
      api.channel.page
        .query({ channelId, tab: contentTab, continuation })
        .then(async (result) => {
          if (!continuation && result.name) {
            setMeta({
              name: result.name,
              description: result.description,
              avatarUrl: result.avatarUrl,
              bannerUrl: result.bannerUrl,
              subscriberCount: result.subscriberCount,
            });
          }
          return {
            items: await resolveChannelPublicationDates(
              result.videos,
              (videoId) => api.video.detail.query({ videoId }),
            ),
            next: result.continuation ?? undefined,
          };
        }),
    (video) => video.videoId,
    [channelId, contentTab],
  );
  const videos = useMemo(() => sortChannelVideos(page.items), [page.items]);
  const resume = useResumeMap(videos);
  const actions = useVideoActions({
    videoId: "",
    channelId,
    channelName: meta.name,
  });
  const name = meta.name ?? channelName ?? "Channel";

  const shelves = chunkShelves(videos, SHELF_SIZE, (shelfVideos, offset) =>
    videoShelf({
      key: `${contentTab}-${offset}`,
      title:
        contentTab === "shorts"
          ? offset === 0
            ? "Shorts"
            : "More Shorts"
          : offset === 0
            ? "Latest videos"
            : "Older videos",
      videos: shelfVideos,
      resume,
      shorts: contentTab === "shorts",
      onPlay: (index) =>
        contentTab === "shorts"
          ? navigation.push({
              name: "shorts",
              videos,
              index: offset + index,
            })
          : playVideo(navigation, videos, offset + index, name),
      onMenu: (video) => openMenu(video),
    }),
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        {meta.bannerUrl ? (
          <Image
            source={{ uri: meta.bannerUrl }}
            style={styles.banner}
            resizeMode="cover"
          />
        ) : null}
        <View style={styles.bannerScrim} />
        <View style={styles.identity}>
          <Avatar uri={meta.avatarUrl} name={name} size={72} />
          <View style={styles.identityText}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            {formatSubscribers(meta.subscriberCount) ? (
              <Text style={styles.meta}>
                {formatSubscribers(meta.subscriberCount)}
              </Text>
            ) : null}
          </View>
          <Button
            label={actions.subscribed ? "Subscribed" : "Subscribe"}
            icon={actions.subscribed ? "bell-check" : "bell-plus-outline"}
            variant={actions.subscribed ? "secondary" : "primary"}
            disabled={actions.subscribed === null}
            onPress={actions.toggleSubscription}
          />
        </View>
        <View style={styles.tabs}>
          <Button
            label="Videos"
            active={tab === "videos"}
            hasTVPreferredFocus
            onPress={() => setTab("videos")}
          />
          <Button
            label="Shorts"
            active={tab === "shorts"}
            onPress={() => setTab("shorts")}
          />
          <Button
            label="About"
            active={tab === "about"}
            onPress={() => setTab("about")}
          />
          {tab === "videos" && videos.length > 0 ? (
            <Button
              label="Play all"
              icon="play"
              onPress={() => playVideo(navigation, videos, 0, name)}
            />
          ) : null}
        </View>
      </View>

      <View style={styles.body}>
        {tab === "about" ? (
          <About
            description={meta.description}
            subscribers={meta.subscriberCount}
          />
        ) : page.loading ? (
          <Loading />
        ) : page.error ? (
          <ErrorState message={page.error} onRetry={page.refetch} />
        ) : shelves.length === 0 ? (
          <EmptyState
            icon="video-off-outline"
            title={contentTab === "shorts" ? "No Shorts" : "No videos"}
          />
        ) : (
          <ShelfList
            shelves={shelves}
            onEndReached={page.loadMore}
            loadingMore={page.loadingMore}
            focusFirst={false}
          />
        )}
      </View>
    </View>
  );
}

function About({
  description,
  subscribers,
}: {
  description?: string;
  subscribers?: number;
}) {
  const paragraphs = (description ?? "")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  return (
    <ScrollView
      contentContainerStyle={styles.about}
      showsVerticalScrollIndicator={false}
    >
      {formatSubscribers(subscribers) ? (
        <Text style={styles.meta}>{formatSubscribers(subscribers)}</Text>
      ) : null}
      {(paragraphs.length > 0
        ? paragraphs
        : ["This channel has no description."]
      ).map((paragraph, index) => (
        // Focusable blocks are what let the D-pad scroll long text.
        <Pressable
          key={`${index}-${paragraph.slice(0, 12)}`}
          style={({ focused }) => [
            styles.paragraph,
            focused && styles.paragraphFocused,
          ]}
        >
          <Text style={styles.aboutText}>{paragraph}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space.xl,
    gap: space.md,
  },
  banner: { ...StyleSheet.absoluteFillObject, opacity: 0.5 },
  bannerScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.scrim,
    top: 60,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: space.lg },
  identityText: { flex: 1 },
  name: { color: colors.text, fontSize: font.xxl, fontWeight: "800" },
  meta: { color: colors.textMuted, fontSize: font.md },
  tabs: { flexDirection: "row", gap: space.sm, paddingBottom: space.sm },
  body: { flex: 1, paddingLeft: layout.screenPadding - space.sm },
  about: {
    gap: space.sm,
    paddingVertical: space.lg,
    paddingRight: layout.screenPadding,
    maxWidth: 820,
  },
  paragraph: {
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: "transparent",
  },
  paragraphFocused: {
    borderColor: colors.focus,
    backgroundColor: colors.surface,
  },
  aboutText: { color: colors.text, fontSize: font.md, lineHeight: 22 },
});
