import {
  SubscriptionsHeader,
  SubscriptionsSkeleton,
} from "@/components/subscriptions/subscriptions-view";

export default function SubscriptionsLoading() {
  return (
    <div className="flex flex-col gap-9 pt-6 pb-10 lg:gap-11 lg:pt-9">
      <output className="sr-only">Loading subscriptions</output>
      <SubscriptionsHeader />
      <SubscriptionsSkeleton />
    </div>
  );
}
