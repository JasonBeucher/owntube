import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api, type UnifiedComment, type VideoDetail } from "@/lib/api";
import {
  formatCountLabel,
  formatDuration,
  formatPublished,
  formatSubscribers,
  formatViews,
} from "@/lib/format";
import { usePaged } from "@/lib/query";
import { useOverlay } from "@/navigation";
import { colors, font, radius, space } from "@/theme";
import { Button } from "@/ui/Button";
import { Avatar } from "@/ui/cards";
import { MenuRow, Sheet } from "@/ui/Sheet";
import { ErrorState, Loading } from "@/ui/states";

/**
 * Text that has to be scrolled with a D-pad is cut into focusable blocks:
 * focus moving down is what scrolls a ScrollView on Android TV.
 */
function ReadableBlock({ children }: { children: ReactNode }) {
  return (
    <Pressable
      style={({ focused }) => [styles.block, focused && styles.blockFocused]}
    >
      {children}
    </Pressable>
  );
}

export function DescriptionSheet({ detail }: { detail: VideoDetail }) {
  const stats = [
    formatViews(detail.viewCount),
    formatPublished(detail),
    detail.durationSeconds ? formatDuration(detail.durationSeconds) : null,
  ]
    .filter(Boolean)
    .join(" • ");
  const paragraphs = (detail.description ?? "")
    .split(/\n{2,}/)
    .flatMap((paragraph) => {
      // Very long paragraphs would scroll past the screen in one focus step.
      const lines = paragraph.split("\n");
      const chunks: string[] = [];
      for (let i = 0; i < lines.length; i += 6) {
        chunks.push(lines.slice(i, i + 6).join("\n"));
      }
      return chunks;
    })
    .map((text) => text.trim())
    .filter(Boolean);

  return (
    <Sheet title={detail.title} subtitle={stats} wide>
      {detail.channelName ? (
        <ReadableBlock>
          <View style={styles.channelRow}>
            <Avatar
              uri={detail.channelAvatarUrl}
              name={detail.channelName}
              size={36}
            />
            <View>
              <Text style={styles.channelName}>{detail.channelName}</Text>
              {detail.channelSubscriberCount ? (
                <Text style={styles.meta}>
                  {formatSubscribers(detail.channelSubscriberCount)}
                </Text>
              ) : null}
            </View>
          </View>
        </ReadableBlock>
      ) : null}
      {paragraphs.length === 0 ? (
        <ReadableBlock>
          <Text style={styles.meta}>No description.</Text>
        </ReadableBlock>
      ) : (
        paragraphs.map((paragraph, index) => (
          <ReadableBlock key={`${index}-${paragraph.slice(0, 16)}`}>
            <Text style={styles.body}>{paragraph}</Text>
          </ReadableBlock>
        ))
      )}
    </Sheet>
  );
}

export function ChaptersSheet({
  chapters,
  currentTime,
  onSeek,
}: {
  chapters: { startSeconds: number; title: string }[];
  currentTime: number;
  onSeek: (seconds: number) => void;
}) {
  const overlay = useOverlay();
  const currentIndex = chapters.reduce(
    (found, chapter, index) =>
      chapter.startSeconds <= currentTime ? index : found,
    0,
  );
  return (
    <Sheet title="Chapters">
      {chapters.map((chapter, index) => (
        <MenuRow
          key={`${chapter.startSeconds}-${chapter.title}`}
          item={{
            label: chapter.title,
            detail: formatDuration(chapter.startSeconds),
            selected: index === currentIndex,
            onSelect: () => onSeek(chapter.startSeconds),
          }}
          hasTVPreferredFocus={index === currentIndex}
          onPress={() => {
            overlay.close();
            onSeek(chapter.startSeconds);
          }}
        />
      ))}
    </Sheet>
  );
}

export function CommentsSheet({
  videoId,
  title,
}: {
  videoId: string;
  title: string;
}) {
  const [sortBy, setSortBy] = useState<"top" | "new">("top");
  const comments = usePaged<UnifiedComment, string>(
    (continuation) =>
      api.video.comments
        .query({ videoId, sortBy, continuation })
        .then((page) => ({
          items: page.disabled ? [] : page.comments,
          next: page.continuation ?? undefined,
        })),
    (comment) => comment.commentId,
    [videoId, sortBy],
  );

  return (
    <Sheet title="Comments" subtitle={title} wide>
      <View style={styles.sortRow}>
        <Button
          label="Top"
          active={sortBy === "top"}
          onPress={() => setSortBy("top")}
          hasTVPreferredFocus
        />
        <Button
          label="Newest"
          active={sortBy === "new"}
          onPress={() => setSortBy("new")}
        />
      </View>
      {comments.loading ? <Loading /> : null}
      {comments.error ? (
        <ErrorState message={comments.error} onRetry={comments.refetch} />
      ) : null}
      {!comments.loading && !comments.error && comments.items.length === 0 ? (
        <Text style={styles.meta}>No comments.</Text>
      ) : null}
      {comments.items.map((comment, index) => (
        <Pressable
          key={comment.commentId}
          onFocus={() => {
            if (index >= comments.items.length - 3) comments.loadMore();
          }}
          style={({ focused }) => [
            styles.block,
            focused && styles.blockFocused,
          ]}
        >
          <View style={styles.commentHeader}>
            <Avatar
              uri={comment.authorAvatarUrl}
              name={comment.author}
              size={28}
            />
            <Text style={styles.author} numberOfLines={1}>
              {comment.author}
            </Text>
            {comment.isPinned ? <Text style={styles.meta}>Pinned</Text> : null}
            {comment.publishedText ? (
              <Text style={styles.meta}>{comment.publishedText}</Text>
            ) : null}
          </View>
          <Text style={styles.body}>{comment.text}</Text>
          {comment.likeCount || comment.replyCount ? (
            <Text style={styles.meta}>
              {[
                comment.likeCount
                  ? formatCountLabel(comment.likeCount, "like")
                  : null,
                comment.replyCount
                  ? formatCountLabel(comment.replyCount, "reply", "replies")
                  : null,
              ]
                .filter(Boolean)
                .join(" • ")}
            </Text>
          ) : null}
        </Pressable>
      ))}
      {comments.loadingMore ? <Loading /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: "transparent",
  },
  blockFocused: { borderColor: colors.focus, backgroundColor: colors.surface },
  channelRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  channelName: { color: colors.text, fontSize: font.lg, fontWeight: "700" },
  body: { color: colors.text, fontSize: font.md, lineHeight: 21 },
  meta: { color: colors.textMuted, fontSize: font.sm },
  sortRow: { flexDirection: "row", gap: space.sm, marginBottom: space.sm },
  commentHeader: { flexDirection: "row", alignItems: "center", gap: space.sm },
  author: {
    color: colors.text,
    fontSize: font.md,
    fontWeight: "700",
    flexShrink: 1,
  },
});
