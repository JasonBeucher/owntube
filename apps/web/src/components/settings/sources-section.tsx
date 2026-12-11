"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HealthPill } from "@/components/settings/health-pill";
import {
  SOURCE_NAMES,
  type SourceKind,
} from "@/components/settings/instance-draft";
import { InstanceEditor } from "@/components/settings/instance-editor";
import type { SettingsData } from "@/components/settings/settings-patch";
import {
  SettingsCard,
  SettingsSection,
} from "@/components/settings/settings-section";
import {
  describeInstanceHealth,
  displayInstanceUrl,
  type SourceOrigin,
  sourceOrigin,
} from "@/components/settings/source-health";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { useHydrated } from "@/hooks/use-hydrated";
import type { InstanceSourceRow } from "@/server/services/proxy";
import { trpc } from "@/trpc/react";

const SOURCE_KINDS: readonly SourceKind[] = ["piped", "invidious"];

const ORIGIN_LABEL: Record<SourceOrigin, string> = {
  account: "Your instances",
  server: "Server default",
  off: "Off on this server",
  none: "Not set up",
};

function emptyText(origin: SourceOrigin, name: string): string {
  return origin === "off"
    ? `The server's configuration turns ${name} off. Add an instance to use it on your account.`
    : `No ${name} instance is set up yet. Add one to use this source.`;
}

function SourceCard({
  kind,
  source,
  checking,
  nowMs,
  onTest,
  onEdit,
}: {
  kind: SourceKind;
  source: InstanceSourceRow;
  checking: boolean;
  nowMs: number | null;
  onTest: () => void;
  onEdit: () => void;
}) {
  const name = SOURCE_NAMES[kind];
  const origin = sourceOrigin(source);
  const hasInstances = source.health.length > 0;

  return (
    <SettingsCard>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-display text-[1.1875rem] font-bold">{name}</h3>
        <span className="text-sm text-muted">{ORIGIN_LABEL[origin]}</span>
      </div>
      {hasInstances ? (
        <ul className="flex flex-col">
          {source.health.map((health, index) => {
            const view = describeInstanceHealth(health, nowMs);
            const url = health.url ?? "";
            const preferred =
              source.urls.length > 1 && source.preferredUrl === url;
            return (
              <li
                key={url || index}
                className="flex flex-col gap-1.5 border-t border-line pt-3 not-last:pb-3 first:border-t-0 first:pt-0"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="min-w-0 font-mono text-sm break-all text-fg-2">
                    {displayInstanceUrl(url)}
                  </span>
                  {preferred ? <Badge>Preferred</Badge> : null}
                  <HealthPill
                    className="ml-auto"
                    label={checking ? "Checking…" : view.label}
                    tone={checking ? "neutral" : view.tone}
                    pending={checking}
                  />
                </div>
                {view.detail ? (
                  <p className="text-sm text-fg-2">{view.detail}</p>
                ) : null}
                {view.error ? (
                  <p
                    className="line-clamp-2 font-mono text-xs break-all text-muted"
                    title={view.error}
                  >
                    {view.error}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-md text-fg-2">{emptyText(origin, name)}</p>
      )}
      <div className="flex flex-wrap gap-2.5">
        {hasInstances ? (
          <Button onClick={onTest} disabled={checking}>
            {checking ? "Testing…" : "Test again"}
          </Button>
        ) : null}
        <Button onClick={onEdit}>
          {hasInstances ? "Change instances" : "Add an instance"}
        </Button>
      </div>
    </SettingsCard>
  );
}

export function SourcesSection({ settings }: { settings: SettingsData }) {
  const utils = trpc.useUtils();
  const hydrated = useHydrated();
  const [checking, setChecking] = useState(false);
  const [sheet, setSheet] = useState<{
    kind: SourceKind;
    open: boolean;
    /** Remounts the editor on every opening so it starts from the saved list. */
    version: number;
  }>({ kind: "piped", open: false, version: 0 });
  const sources = settings.instanceSources;

  const runCheck = useCallback(async () => {
    setChecking(true);
    try {
      await utils.client.settings.checkInstances.query(undefined);
      // The check records each instance's health on the server; `settings.get`
      // reads it back with the right origin (account list or server default),
      // which the check's own answer does not keep.
      await utils.settings.get.invalidate();
    } catch {
      toast("Couldn't test the sources. Try again.");
    } finally {
      setChecking(false);
    }
  }, [utils]);

  // Instances nothing has asked since the server started get one check on open.
  const needsFirstCheck = SOURCE_KINDS.some((kind) =>
    sources[kind].health.some((health) => health.status === "unknown"),
  );
  const firstCheckDone = useRef(false);
  useEffect(() => {
    if (!needsFirstCheck || firstCheckDone.current) return;
    firstCheckDone.current = true;
    void runCheck();
  }, [needsFirstCheck, runCheck]);

  const closeSheet = useCallback(
    () => setSheet((current) => ({ ...current, open: false })),
    [],
  );
  const editing = sheet.kind;
  const savedUrls =
    editing === "piped" ? settings.pipedBaseUrls : settings.invidiousBaseUrls;
  const savedPreferred =
    editing === "piped"
      ? settings.preferredPipedBaseUrl
      : settings.preferredInvidiousBaseUrl;

  return (
    <SettingsSection
      id="sources"
      title="Sources"
      intro="Where videos come from. No Google account, no tracking: owntube asks these instances and keeps the answers on this server."
    >
      {SOURCE_KINDS.map((kind) => (
        <SourceCard
          key={kind}
          kind={kind}
          source={sources[kind]}
          checking={checking}
          nowMs={hydrated ? Date.now() : null}
          onTest={() => void runCheck()}
          onEdit={() =>
            setSheet((current) => ({
              kind,
              open: true,
              version: current.version + 1,
            }))
          }
        />
      ))}
      <Sheet
        open={sheet.open}
        onClose={closeSheet}
        title={`${SOURCE_NAMES[editing]} instances`}
        description="Leave the list empty to use the server's default."
      >
        <InstanceEditor
          key={sheet.version}
          kind={editing}
          source={sources[editing]}
          savedUrls={savedUrls}
          savedPreferred={savedPreferred}
          onDone={() => {
            closeSheet();
            void runCheck();
          }}
        />
      </Sheet>
    </SettingsSection>
  );
}
