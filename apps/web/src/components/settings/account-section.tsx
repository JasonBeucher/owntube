import {
  SettingsCard,
  SettingsSection,
} from "@/components/settings/settings-section";
import { Button } from "@/components/ui/button";
import { IconLogout } from "@/components/ui/icons";
import { signOutAction } from "@/server/auth-actions";

export function AccountSection({ email }: { email: string | null }) {
  const initial = email?.trim().charAt(0).toUpperCase() || "?";
  return (
    <SettingsSection id="account" title="Account">
      <SettingsCard>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <span
            aria-hidden="true"
            className="grid size-11 shrink-0 place-items-center rounded-card bg-accent font-display text-lg font-extrabold text-accent-fg"
          >
            {initial}
          </span>
          <div className="min-w-0 flex-[1_1_14rem]">
            <p className="text-sm text-muted">Signed in as</p>
            <p className="text-md font-semibold break-all">
              {email ?? "Your account"}
            </p>
          </div>
          <form action={signOutAction} className="max-sm:w-full">
            <Button type="submit" variant="outline" className="max-sm:w-full">
              <IconLogout size={18} />
              Sign out
            </Button>
          </form>
        </div>
      </SettingsCard>
    </SettingsSection>
  );
}
