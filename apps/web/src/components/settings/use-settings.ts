"use client";

import { useCallback } from "react";
import {
  applySettingsPatch,
  type DependentQuery,
  queriesAffectedBy,
  type SettingsData,
} from "@/components/settings/settings-patch";
import { toast } from "@/components/ui/toast";
import { trpc } from "@/trpc/react";

/** The account settings, starting from what the server rendered. */
export function useSettingsData(initial: SettingsData): SettingsData {
  const query = trpc.settings.get.useQuery(undefined, { initialData: initial });
  return query.data ?? initial;
}

/**
 * Saves a partial change as soon as a control moves. The page shows the new
 * value at once; on failure it says so and reloads what the server kept.
 */
export function useSaveSettings() {
  const utils = trpc.useUtils();

  const refresh = useCallback(
    (query: DependentQuery): Promise<void> => {
      switch (query) {
        case "settings.get":
          return utils.settings.get.invalidate();
        case "feed.home":
          return utils.feed.home.invalidate();
        case "trending.list":
          return utils.trending.list.invalidate();
        case "shorts.feed":
          return utils.shorts.feed.invalidate();
        case "taste.deck":
          return utils.taste.deck.invalidate();
        case "subscriptions":
          return utils.subscriptions.invalidate();
      }
    },
    [utils],
  );

  return trpc.settings.update.useMutation({
    onMutate: async (patch) => {
      await utils.settings.get.cancel();
      utils.settings.get.setData(undefined, (current) =>
        current ? applySettingsPatch(current, patch) : current,
      );
    },
    onError: () => {
      toast("Couldn't save that change. Try again.");
      void utils.settings.get.invalidate();
    },
    onSuccess: (_saved, patch) => {
      for (const query of queriesAffectedBy(patch)) void refresh(query);
    },
  });
}
