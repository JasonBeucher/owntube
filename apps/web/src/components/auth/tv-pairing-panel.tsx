"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/field";
import { trpc } from "@/trpc/react";

export function TvPairingPanel({
  isLoggedIn,
  userCode,
}: {
  isLoggedIn: boolean;
  userCode: string;
}) {
  const approval = trpc.auth.approveDevicePairing.useMutation();
  const pairPath = `/tv/pair?code=${encodeURIComponent(userCode)}`;
  const loginHref = `/login?callbackUrl=${encodeURIComponent(pairPath)}`;
  const isExpired =
    approval.data?.status === "expired" ||
    approval.error?.data?.code === "BAD_REQUEST";

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-card border border-line bg-raised p-4 text-center">
        <p className="text-sm font-semibold text-muted">TV code</p>
        <p className="mt-1 font-mono text-2xl font-semibold">{userCode}</p>
      </div>

      {!isLoggedIn ? (
        <Button asChild variant="primary">
          <Link href={loginHref}>Sign in to connect</Link>
        </Button>
      ) : approval.data?.status === "approved" ? (
        <output className="text-md text-ok">
          TV connected. You can return to the TV.
        </output>
      ) : isExpired ? (
        <FormAlert>This code expired. Request a new code on the TV.</FormAlert>
      ) : (
        <>
          <Button
            variant="primary"
            disabled={approval.isPending}
            onClick={() => approval.mutate({ userCode })}
          >
            {approval.isPending ? "Connecting…" : "Connect TV"}
          </Button>
          {approval.error ? (
            <FormAlert>Could not connect this TV.</FormAlert>
          ) : null}
        </>
      )}
    </div>
  );
}
