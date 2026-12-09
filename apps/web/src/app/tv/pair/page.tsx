import type { Metadata } from "next";
import { TvPairingPanel } from "@/components/auth/tv-pairing-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { auth } from "@/server/auth";
import { normalizeDevicePairingUserCode } from "@/server/device-pairing";

type TvPairPageProps = {
  searchParams: Promise<{
    code?: string | string[];
  }>;
};

export const metadata: Metadata = {
  title: "Connect TV",
};

function firstSearchParam(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : (value?.[0] ?? "");
}

export default async function TvPairPage({ searchParams }: TvPairPageProps) {
  const sp = await searchParams;
  const rawCode = firstSearchParam(sp.code).trim();
  const userCode = normalizeDevicePairingUserCode(rawCode);
  const session = await auth();
  const isLoggedIn = Boolean(session?.user?.id);
  const pairPath = `/tv/pair?code=${encodeURIComponent(userCode)}`;
  const loginHref = `/login?callbackUrl=${encodeURIComponent(pairPath)}`;

  return (
    <main className="ot-page">
      {userCode ? (
        <TvPairingPanel
          isLoggedIn={isLoggedIn}
          loginHref={loginHref}
          userCode={userCode}
        />
      ) : (
        // The TV offers this page as an alternative to the QR code ("open …/tv/pair
        // and enter the code"), so it must accept the code typed by hand.
        <form
          action="/tv/pair"
          method="get"
          className="mx-auto w-full max-w-md space-y-3 rounded-[var(--radius-card)] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5"
        >
          <h1 className="text-xl font-semibold">Connect a TV</h1>
          <label
            htmlFor="tv-pairing-code"
            className="block text-sm text-[hsl(var(--muted-foreground))]"
          >
            Enter the code shown on the TV.
          </label>
          <Input
            id="tv-pairing-code"
            name="code"
            placeholder="ABCD-1234"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            defaultValue={rawCode}
            required
          />
          {rawCode ? (
            <p className="text-sm text-[hsl(var(--destructive))]">
              That code doesn't look right: it has 8 letters or digits, like
              ABCD-1234.
            </p>
          ) : null}
          <Button type="submit" className="w-full">
            Continue
          </Button>
        </form>
      )}
    </main>
  );
}
