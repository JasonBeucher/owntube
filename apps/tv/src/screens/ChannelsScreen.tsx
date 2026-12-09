import { FlatList, StyleSheet, Text, View } from "react-native";
import { api, errorMessage } from "@/lib/api";
import { invalidate, useQuery } from "@/lib/query";
import { useNavigation, useOverlay } from "@/navigation";
import { colors, font, layout, space } from "@/theme";
import { ChannelCard } from "@/ui/cards";
import { MenuSheet } from "@/ui/Sheet";
import {
  EmptyState,
  ErrorState,
  Loading,
  useRefreshErrorToast,
} from "@/ui/states";
import { toast } from "@/ui/toast";

const COLUMNS = 6;

/** Every subscribed channel as a grid; long-press to unsubscribe. */
export function ChannelsScreen() {
  const navigation = useNavigation();
  const overlay = useOverlay();
  const channels = useQuery(
    () => api.subscriptions.listDetailed.query(),
    [],
    ["subscriptions"],
  );
  useRefreshErrorToast(channels.error, channels.data !== undefined);

  if (channels.loading) {
    return (
      <Loading
        label="Loading your channels"
        action={{ label: "Back", onPress: navigation.pop }}
      />
    );
  }
  if (!channels.data) {
    return (
      <ErrorState
        message={channels.error ?? "Channels unavailable."}
        onRetry={channels.refetch}
      />
    );
  }
  const rows = [...channels.data].sort((a, b) =>
    a.channelName.localeCompare(b.channelName),
  );
  if (rows.length === 0) {
    return (
      <EmptyState
        icon="youtube-subscription"
        title="No subscriptions yet"
        action={{ label: "Back", onPress: navigation.pop }}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.heading}>All channels • {rows.length}</Text>
      <FlatList
        // Android detaches off-screen rows by default, and detached views
        // can't take D-pad focus: moving onto them would only scroll.
        removeClippedSubviews={false}
        data={rows}
        numColumns={COLUMNS}
        keyExtractor={(channel) => channel.channelId}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.grid}
        renderItem={({ item: channel, index }) => (
          <ChannelCard
            name={channel.channelName}
            avatarUrl={channel.avatarUrl}
            hasTVPreferredFocus={index === 0}
            onPress={() =>
              navigation.push({
                name: "channel",
                channelId: channel.channelId,
                channelName: channel.channelName,
              })
            }
            onLongPress={() =>
              overlay.show(
                <MenuSheet
                  title={channel.channelName}
                  items={[
                    {
                      label: "Go to channel",
                      icon: "account-box-outline",
                      onSelect: () =>
                        navigation.push({
                          name: "channel",
                          channelId: channel.channelId,
                          channelName: channel.channelName,
                        }),
                    },
                    {
                      label: "Unsubscribe",
                      icon: "bell-remove-outline",
                      destructive: true,
                      onSelect: () =>
                        api.subscriptions.remove
                          .mutate({ channelId: channel.channelId })
                          .then(() => {
                            invalidate("subscriptions");
                            toast(`Unsubscribed from ${channel.channelName}`);
                          })
                          .catch((error: unknown) =>
                            toast(errorMessage(error)),
                          ),
                    },
                  ]}
                />,
              )
            }
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingTop: space.xl,
    paddingHorizontal: layout.screenPadding,
  },
  heading: {
    color: colors.text,
    fontSize: font.xl,
    fontWeight: "800",
    marginBottom: space.md,
  },
  grid: { paddingBottom: space.xxl, gap: space.xl },
  gridRow: { gap: space.xl },
});
