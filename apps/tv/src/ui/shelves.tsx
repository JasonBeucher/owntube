import {
  memo,
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TVFocusGuideView,
  View,
} from "react-native";
import { useLayer } from "@/navigation";
import { colors, font, layout, space } from "@/theme";

export type ShelfKind = "videos" | "shorts" | "channels";

/** Fixed row heights let the list pin the focused row near the top. */
const TITLE_BLOCK = 30;
const ROW_PADDING = 10;
const ROW_HEIGHT: Record<ShelfKind, number> = {
  videos: TITLE_BLOCK + layout.cardThumbHeight + 86 + ROW_PADDING * 2,
  shorts: TITLE_BLOCK + layout.shortCardThumbHeight + 48 + ROW_PADDING * 2,
  channels: TITLE_BLOCK + 96 + 52 + ROW_PADDING * 2,
};
const ITEM_WIDTH: Record<ShelfKind, number> = {
  videos: layout.cardWidth,
  shorts: layout.shortCardWidth,
  channels: layout.channelCardWidth,
};

export type ShelfItemProps = {
  onFocus: () => void;
  hasTVPreferredFocus: boolean;
};

export type Shelf = {
  key: string;
  title: string;
  subtitle?: string;
  kind: ShelfKind;
  count: number;
  itemKey: (index: number) => string;
  renderItem: (index: number, props: ShelfItemProps) => ReactElement;
  /** Called when focus nears the end of this row (horizontal paging). */
  onEndReached?: () => void;
};

type Props = {
  shelves: Shelf[];
  /** Vertical paging: more shelves when focus nears the bottom. */
  onEndReached?: () => void;
  loadingMore?: boolean;
  /**
   * Takes focus on the first card when the shelves first appear. Screens
   * request focus as they mount, usually while still loading with nothing
   * focusable, so without this the remote starts with nothing selected.
   */
  focusFirst?: boolean;
  /** Notified with the shelf/item that took focus (spotlight header). */
  onItemFocus?: (shelfIndex: number, itemIndex: number) => void;
};

/**
 * Stacked horizontal shelves. The focused row is scrolled to the top of the
 * list so the eye never has to hunt for focus, and each row remembers the
 * column it was left at (autoFocus guide), like YouTube TV.
 */
export function ShelfList({
  shelves,
  onEndReached,
  loadingMore,
  focusFirst = true,
  onItemFocus,
}: Props) {
  const listRef = useRef<FlatList<Shelf>>(null);
  const layer = useLayer();
  const focusedShelfRef = useRef<string | null>(null);
  // Offset the focused shelf was scrolled to, i.e. pinned at the top.
  const pinnedOffsetRef = useRef(0);
  // Only on first appearance: later refreshes must not yank focus around.
  const claimFocusRef = useRef(focusFirst && layer.active);
  useEffect(() => {
    claimFocusRef.current = false;
  }, []);
  const offsets = useRef<number[]>([]);
  offsets.current = [];
  let offset = 0;
  for (const shelf of shelves) {
    offsets.current.push(offset);
    offset += ROW_HEIGHT[shelf.kind];
  }

  const getItemLayout = useCallback(
    (data: ArrayLike<Shelf> | null | undefined, index: number) => {
      const shelf = data?.[index];
      return {
        length: shelf ? ROW_HEIGHT[shelf.kind] : 0,
        offset: offsets.current[index] ?? 0,
        index,
      };
    },
    [],
  );
  const active = layer.active;
  const shelfCount = shelves.length;
  const handleItemFocus = useCallback(
    (shelfKey: string, shelfIndex: number, itemIndex: number) => {
      if (!active) return;
      if (focusedShelfRef.current !== shelfKey) {
        focusedShelfRef.current = shelfKey;
        pinnedOffsetRef.current = offsets.current[shelfIndex] ?? 0;
        listRef.current?.scrollToOffset({
          offset: pinnedOffsetRef.current,
          animated: true,
        });
      }
      onItemFocus?.(shelfIndex, itemIndex);
      if (shelfIndex === shelfCount - 1 && (shelfIndex > 0 || itemIndex > 0)) {
        onEndReached?.();
      }
    },
    [active, onItemFocus, onEndReached, shelfCount],
  );

  // Shelves that arrive late (subscriptions, Shorts, Continue watching after
  // a video) are inserted above the focused one and would push it off
  // screen: follow it so it stays pinned at the top.
  useEffect(() => {
    const index = shelves.findIndex(
      (shelf) => shelf.key === focusedShelfRef.current,
    );
    if (index < 0) return;
    const offset = offsets.current[index] ?? 0;
    if (offset === pinnedOffsetRef.current) return;
    pinnedOffsetRef.current = offset;
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, [shelves]);

  return (
    <FlatList
      // Android detaches off-screen rows by default, and detached views
      // can't take D-pad focus: moving onto them would only scroll.
      removeClippedSubviews={false}
      ref={listRef}
      data={shelves}
      keyExtractor={(shelf) => shelf.key}
      getItemLayout={getItemLayout}
      renderItem={({ item: shelf, index: shelfIndex }) => (
        <ShelfRow
          shelf={shelf}
          shelfIndex={shelfIndex}
          focusFirst={claimFocusRef.current && shelfIndex === 0}
          onItemFocus={handleItemFocus}
        />
      )}
      initialNumToRender={2}
      maxToRenderPerBatch={1}
      windowSize={3}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.listContent}
      ListFooterComponent={
        loadingMore ? (
          <ActivityIndicator
            style={styles.footer}
            color={colors.brand}
            size="small"
          />
        ) : null
      }
    />
  );
}

const ShelfRow = memo(function ShelfRow({
  shelf,
  shelfIndex,
  focusFirst,
  onItemFocus,
}: {
  shelf: Shelf;
  shelfIndex: number;
  focusFirst: boolean;
  onItemFocus: (
    shelfKey: string,
    shelfIndex: number,
    itemIndex: number,
  ) => void;
}) {
  const indexes = useMemo(
    () => Array.from({ length: shelf.count }, (_, index) => index),
    [shelf.count],
  );
  return (
    <View style={[styles.row, { height: ROW_HEIGHT[shelf.kind] }]}>
      <View style={styles.titleBlock}>
        <Text style={styles.title} numberOfLines={1}>
          {shelf.title}
        </Text>
        {shelf.subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {shelf.subtitle}
          </Text>
        ) : null}
      </View>
      <TVFocusGuideView autoFocus style={styles.rowGuide}>
        <FlatList
          // Android detaches off-screen rows by default, and detached views
          // can't take D-pad focus: moving onto them would only scroll.
          removeClippedSubviews={false}
          horizontal
          data={indexes}
          keyExtractor={(index) => shelf.itemKey(index)}
          renderItem={({ item: index }) =>
            shelf.renderItem(index, {
              hasTVPreferredFocus: focusFirst && index === 0,
              onFocus: () => {
                onItemFocus(shelf.key, shelfIndex, index);
                if (index >= shelf.count - 4) shelf.onEndReached?.();
              },
            })
          }
          getItemLayout={(_data, index) => ({
            length: ITEM_WIDTH[shelf.kind] + layout.gap,
            offset: (ITEM_WIDTH[shelf.kind] + layout.gap) * index,
            index,
          })}
          ItemSeparatorComponent={Gap}
          initialNumToRender={4}
          maxToRenderPerBatch={2}
          windowSize={3}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rowContent}
        />
      </TVFocusGuideView>
    </View>
  );
});

function Gap() {
  return <View style={{ width: layout.gap }} />;
}

const styles = StyleSheet.create({
  listContent: { paddingBottom: 260 },
  footer: { paddingVertical: space.xl },
  row: { paddingTop: ROW_PADDING },
  titleBlock: {
    height: TITLE_BLOCK,
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.md,
    paddingHorizontal: space.sm,
  },
  title: { color: colors.text, fontSize: font.lg, fontWeight: "700" },
  subtitle: { color: colors.textDim, fontSize: font.sm },
  rowGuide: { flex: 1 },
  rowContent: {
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
  },
});
