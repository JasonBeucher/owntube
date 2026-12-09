import { PageHeader } from "@/components/layout/page-header";

export default function TrendingLoading() {
  return (
    <main className="ot-page space-y-6">
      <PageHeader title="Explore" />
      <p className="text-sm text-[hsl(var(--muted-foreground))]">
        Loading trending…
      </p>
    </main>
  );
}
