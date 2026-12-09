import { MaterialCommunityIcons } from "@expo/vector-icons";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, type UnifiedChannel, type UnifiedVideo } from "@/lib/api";
import { formatSubscribers } from "@/lib/format";
import { rememberSearch, usePrefs } from "@/lib/prefs";
import { usePaged } from "@/lib/query";
import { useResumeMap } from "@/lib/resume";
import {
  createSuggestionBudget,
  searchWithQuotaRecovery,
} from "@/lib/search-requests";
import { getInstanceUrl } from "@/lib/session";
import { playVideo, useLayer, useNavigation } from "@/navigation";
import { colors, font, radius, space } from "@/theme";
import { Button, type PressableRef } from "@/ui/Button";
import { ChannelCard } from "@/ui/cards";
import { Keyboard } from "@/ui/Keyboard";
import { type Shelf, ShelfList } from "@/ui/shelves";
import { EmptyState, ErrorState, Loading } from "@/ui/states";
import { useVideoMenu } from "@/ui/video-menu";
import { chunkShelves, videoShelf } from "@/ui/video-shelf";

const SHELF_SIZE = 12;

/**
 * YouTube TV-style search: on-screen keyboard and suggestions on the left,
 * results on the right. Suggestions update while typing; a search runs when a
 * suggestion is picked or Search is pressed.
 */
export function SearchScreen() {
  const layer = useLayer();
  const prefs = usePrefs();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const searchButtonRef = useRef<PressableRef>(null);
  const [suggestionBudget] = useState(createSuggestionBudget);

  useEffect(() => {
    const term = text.trim();
    if (!layer.onTop || term.length < 3 || term === query) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const cacheKey = `${getInstanceUrl()}|${term.toLowerCase()}`;
    const cached = suggestionBudget.read(cacheKey, Date.now());
    if (cached) {
      setSuggestions(cached);
      return;
    }
    const timer = setTimeout(() => {
      suggestionBudget.started(Date.now());
      api.search.suggestions
        .query({ q: term }, { signal: controller.signal })
        .then((result) => {
          if (cancelled) return;
          const values = result.suggestions.slice(0, 8);
          suggestionBudget.store(cacheKey, values, Date.now());
          setSuggestions(values);
        })
        .catch(() => undefined);
    }, suggestionBudget.delay(Date.now()));
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [text, query, layer.onTop, suggestionBudget]);

  const run = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    setText(trimmed);
    setQuery(trimmed);
    rememberSearch(trimmed);
    // A submitted suggestion disappears; restore focus to a persistent control.
    setTimeout(() => searchButtonRef.current?.requestTVFocus(), 0);
  };

  const showingRecent = text.trim().length < 2;
  const chips = showingRecent ? prefs.recentSearches : suggestions;

  return (
    <View style={styles.screen}>
      <View style={styles.left}>
        <View style={styles.queryBox}>
          <MaterialCommunityIcons
            name="magnify"
            size={22}
            color={colors.textMuted}
          />
          <Text
            style={[styles.queryText, !text && styles.placeholder]}
            numberOfLines={1}
          >
            {text || "Search owntube"}
          </Text>
        </View>
        <Keyboard value={text} onChange={setText} hasTVPreferredFocus />
        <Button
          pressableRef={searchButtonRef}
          label="Search"
          icon="magnify"
          variant="primary"
          disabled={!text.trim()}
          onPress={() => run(text)}
          style={styles.searchButton}
        />
        <ScrollView
          style={styles.chips}
          contentContainerStyle={styles.chipsContent}
          showsVerticalScrollIndicator={false}
        >
          {chips.length > 0 ? (
            <Text style={styles.chipsLabel}>
              {showingRecent ? "Recent searches" : "Suggestions"}
            </Text>
          ) : null}
          {chips.map((chip) => (
            <Pressable
              key={chip}
              onPress={() => run(chip)}
              style={({ focused }) => [
                styles.chip,
                focused && styles.chipFocused,
              ]}
            >
              {({ focused }) => (
                <>
                  <MaterialCommunityIcons
                    name={showingRecent ? "history" : "magnify"}
                    size={18}
                    color={focused ? colors.onFocus : colors.textMuted}
                  />
                  <Text
                    style={[styles.chipText, focused && styles.chipTextFocused]}
                    numberOfLines={1}
                  >
                    {chip}
                  </Text>
                </>
              )}
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <View style={styles.results}>
        {query ? (
          <SearchResults key={query} query={query} />
        ) : (
          <EmptyState
            icon="magnify"
            title="Search videos and channels"
            message="Type with the keyboard, or pick the keyboard key to use your remote's voice input."
          />
        )}
      </View>
    </View>
  );
}

const SearchResults = memo(function SearchResults({
  query,
}: {
  query: string;
}) {
  const navigation = useNavigation();
  const openMenu = useVideoMenu();
  const [channels, setChannels] = useState<UnifiedChannel[]>([]);
  const [waitingForQuota, setWaitingForQuota] = useState(false);
  const layer = useLayer();
  const visibleRef = useRef(layer.onTop);
  visibleRef.current = layer.onTop;

  const results = usePaged<UnifiedVideo, string>(
    (continuation, signal) =>
      searchWithQuotaRecovery(
        () => api.search.videos.query({ q: query, continuation }, { signal }),
        {
          signal,
          onWaiting: setWaitingForQuota,
          isVisible: () => visibleRef.current,
        },
      ).then((page) => {
        if (!continuation) setChannels(page.channels ?? []);
        return { items: page.videos, next: page.continuation ?? undefined };
      }),
    (video) => video.videoId,
    [query],
  );
  const resume = useResumeMap(results.items);

  const shelves = useMemo((): Shelf[] => {
    const rows: Shelf[] = [];
    if (channels.length > 0) {
      rows.push({
        key: "channels",
        title: "Channels",
        kind: "channels",
        count: channels.length,
        itemKey: (index) => channels[index]?.channelId ?? String(index),
        renderItem: (index, props) => {
          const channel = channels[index] as UnifiedChannel;
          return (
            <ChannelCard
              name={channel.name}
              avatarUrl={channel.avatarUrl}
              detail={formatSubscribers(channel.subscriberCount)}
              {...props}
              onPress={() =>
                navigation.push({
                  name: "channel",
                  channelId: channel.channelId,
                  channelName: channel.name,
                })
              }
            />
          );
        },
      });
    }
    rows.push(
      ...chunkShelves(results.items, SHELF_SIZE, (videos, offset) =>
        videoShelf({
          key: `videos-${offset}`,
          title: offset === 0 ? `Results for “${query}”` : "More results",
          videos,
          resume,
          onPlay: (index) =>
            playVideo(navigation, [videos[index] as UnifiedVideo]),
          onMenu: (video) => openMenu(video),
        }),
      ),
    );
    return rows;
  }, [channels, results.items, resume, query, navigation, openMenu]);

  const waitingMessage =
    "Search is temporarily rate limited. Retrying automatically in up to one minute.";
  if (results.loading)
    return (
      <Loading
        label={waitingForQuota ? waitingMessage : `Searching “${query}”`}
      />
    );
  if (results.error) {
    return <ErrorState message={results.error} onRetry={results.refetch} />;
  }
  if (shelves.length === 0) {
    return (
      <EmptyState
        icon="magnify-close"
        title="No results"
        message="Try different words."
      />
    );
  }
  return (
    <View style={styles.resultsContent}>
      {waitingForQuota ? (
        <Text style={styles.quotaMessage}>{waitingMessage}</Text>
      ) : null}
      <ShelfList
        shelves={shelves}
        onEndReached={results.loadMore}
        loadingMore={results.loadingMore}
        // Focus stays on the keyboard/suggestion the user just pressed.
        focusFirst={false}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: "row", paddingTop: space.xl },
  left: { width: 340, paddingHorizontal: space.md, gap: space.md },
  queryBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    height: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  queryText: { flex: 1, color: colors.text, fontSize: font.lg },
  placeholder: { color: colors.textDim },
  searchButton: { alignSelf: "flex-start" },
  chips: { flex: 1 },
  chipsContent: { gap: 2, paddingBottom: space.xl },
  chipsLabel: {
    color: colors.textDim,
    fontSize: font.sm,
    fontWeight: "700",
    textTransform: "uppercase",
    marginBottom: space.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    height: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
  },
  chipFocused: { backgroundColor: colors.focus },
  chipText: { flex: 1, color: colors.text, fontSize: font.md },
  chipTextFocused: { color: colors.onFocus, fontWeight: "700" },
  results: { flex: 1 },
  resultsContent: { flex: 1 },
  quotaMessage: {
    color: colors.textMuted,
    fontSize: font.md,
    padding: space.md,
  },
});
