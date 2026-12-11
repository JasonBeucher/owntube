import type { Metadata } from "next";
import { SubscriptionsView } from "@/components/subscriptions/subscriptions-view";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Subscriptions" };

export default async function SubscriptionsPage() {
  await requireViewer("/subscriptions");
  return <SubscriptionsView />;
}
