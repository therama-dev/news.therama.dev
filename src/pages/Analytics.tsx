import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Building2, Cpu, FolderKanban, Globe, Newspaper, Sparkles } from "lucide-react";
import { fetchAnalytics } from "@/lib/api";
import { Seo } from "@/components/Seo";
import { ErrorPanel } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const WINDOWS = [7, 30, 90] as const;

function StatCard({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function BarList({
  title,
  icon,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  items: { label: string; count: number; to?: string }[];
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        {icon}
        <span>{title}</span>
      </h2>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No data yet.</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => {
            const pct = Math.max(4, Math.round((item.count / max) * 100));
            const labelEl = item.to ? (
              <Link to={item.to} className="truncate font-medium hover:underline">
                {item.label}
              </Link>
            ) : (
              <span className="truncate font-medium capitalize">{item.label.replace(/_/g, " ")}</span>
            );
            return (
              <li key={item.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  {labelEl}
                  <span className="shrink-0 tabular-nums text-muted-foreground">{item.count}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary/80 transition-all" style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function Analytics() {
  const [days, setDays] = useState<(typeof WINDOWS)[number]>(30);
  const { data, isLoading, isError, isRefetching, refetch } = useQuery({
    queryKey: ["analytics", days],
    queryFn: ({ signal }) => fetchAnalytics(days, signal),
    staleTime: 60_000,
  });

  const maxDaily = data ? Math.max(1, ...data.daily.map((d) => d.count)) : 1;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Seo
        title="Analytics — AI News"
        description="Public publishing volume, top AI companies, tools, categories, and sources on AI News."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <BarChart3 className="h-6 w-6 text-primary" aria-hidden="true" />
            <span>Public Analytics</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live coverage stats across AI companies, tools, categories, and publishers.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border p-1" role="group" aria-label="Time window">
          {WINDOWS.map((w) => (
            <Button
              key={w}
              size="sm"
              variant={days === w ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setDays(w)}
            >
              {w}d
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-48 w-full rounded-lg" />
        </div>
      ) : isError || !data ? (
        <ErrorPanel onRetry={() => refetch()} retrying={isRefetching} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Total Stories" value={data.totals.stories.toLocaleString()} sub={`${data.totals.summarized.toLocaleString()} AI-summarized`} />
            <StatCard label="Last 24 Hours" value={data.totals.stories_24h} sub="Published stories" />
            <StatCard label="Last 7 Days" value={data.totals.stories_7d} sub="Published stories" />
            <StatCard label="Active Sources" value={data.totals.sources} sub={`${data.totals.companies} companies · ${data.totals.tools} tools`} />
          </div>

          <section className="rounded-lg border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Newspaper className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Daily Stories (Last {data.days} Days)</span>
              </h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {data.daily.reduce((acc, d) => acc + d.count, 0)} stories in window
              </span>
            </div>
            <div className="flex h-36 items-end gap-1 pt-2" role="img" aria-label={`Daily story count over the last ${data.days} days`}>
              {data.daily.map((d) => {
                const hPct = d.count === 0 ? 2 : Math.max(6, Math.round((d.count / maxDaily) * 100));
                return (
                  <div
                    key={d.date}
                    title={`${d.date}: ${d.count} ${d.count === 1 ? "story" : "stories"}`}
                    className="group relative flex h-full flex-1 items-end"
                  >
                    <div
                      className={`w-full rounded-t transition-colors ${d.count > 0 ? "bg-primary/75 group-hover:bg-primary" : "bg-muted"}`}
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-muted-foreground tabular-nums">
              <span>{data.daily[0]?.date}</span>
              <span>{data.daily[data.daily.length - 1]?.date}</span>
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <BarList
              title="Top Companies"
              icon={<Building2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
              items={data.top_companies.map((c) => ({
                label: c.name,
                count: c.story_count,
                to: `/search?company=${encodeURIComponent(c.slug)}`,
              }))}
            />
            <BarList
              title="Top Publishers"
              icon={<Globe className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
              items={data.top_sources.map((s) => ({
                label: s.source_name,
                count: s.count,
                to: `/sources/${encodeURIComponent(s.source_domain)}`,
              }))}
            />
            <BarList
              title="Top AI Tools"
              icon={<Cpu className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
              items={data.top_tools.map((t) => ({
                label: t.name,
                count: t.story_count,
                to: `/search?tool=${encodeURIComponent(t.slug)}`,
              }))}
            />
            <BarList
              title="Categories"
              icon={<FolderKanban className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
              items={data.top_categories.map((c) => ({
                label: c.name,
                count: c.story_count,
                to: `/search?category=${encodeURIComponent(c.slug)}`,
              }))}
            />
            <BarList
              title="Story Types"
              icon={<BarChart3 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
              items={data.by_story_type.map((t) => ({
                label: t.story_type,
                count: t.count,
              }))}
            />
            <BarList
              title="AI Summary Models"
              icon={<Sparkles className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
              items={data.by_summary_model.map((m) => ({
                label: m.model,
                count: m.count,
              }))}
            />
          </div>
        </>
      )}
    </div>
  );
}
