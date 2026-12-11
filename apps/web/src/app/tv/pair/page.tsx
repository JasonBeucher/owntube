import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";
import { TvPairingPanel } from "@/components/auth/tv-pairing-panel";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { normalizeDevicePairingUserCode } from "@/server/device-pairing";
import { getViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Connect TV" };

export default async function TvPairPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const { code } = await searchParams;
  const rawCode = (Array.isArray(code) ? code[0] : code)?.trim() ?? "";
  const userCode = normalizeDevicePairingUserCode(rawCode);
  const isLoggedIn = userCode ? Boolean(await getViewer()) : false;

  return (
    <AuthPage
      title="Connect TV"
      description={
        userCode
          ? "Pair this TV with your owntube account."
          : "Enter the code shown on the TV."
      }
    >
      {userCode ? (
        <TvPairingPanel
          key={userCode}
          isLoggedIn={isLoggedIn}
          userCode={userCode}
        />
      ) : (
        <form action="/tv/pair" method="get" className="flex flex-col gap-4">
          <Field
            label="TV code"
            error={
              rawCode ? "Enter 8 letters or digits, like ABCD-1234." : null
            }
          >
            {(control) => (
              <Input
                {...control}
                name="code"
                placeholder="ABCD-1234"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                defaultValue={rawCode}
                required
              />
            )}
          </Field>
          <Button type="submit" variant="primary">
            Continue
          </Button>
        </form>
      )}
    </AuthPage>
  );
}
