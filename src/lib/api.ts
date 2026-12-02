// Read-only client for the standalone AI News API (https://news-api.therama.dev)
// and shared static social links (https://api-v3.therama.dev).
import type { FeedCursor, Story, StorySource, StoryTag, StoryWithSources, TaxonomyItem } from "@/types/news";

export const NEWS_API_URL = ((import.meta.env.VITE_NEWS_API_URL as string | undefined) || "https://news-api.therama.dev").replace(/\/$/, "");
export const STATIC_API_URL = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || "https://api-v3.therama.dev").replace(/\/$/, "");
export const STATIC_API_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || "sb_publishable_TvfycUXoZ1whU1e-L8qhH-_PwN2YmxB";

export const PAGE_SIZE = 20;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

type Params = Record<string, string | number | undefined>;

export function buildNewsUrl(path: string, params: Params = {}): string {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
  return `${NEWS_API_URL}${path}${qs ? `?${qs}` : ""}`;
}

async function request<T>(url: string, init: RequestInit = {}, signal?: AbortSignal): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(url, { ...init, signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(0, "Network error: the news server could not be reached.");
  }
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new ApiError(resp.status, `API ${resp.status}: ${text.slice(0, 200)}`);
  }
  return resp.json() as Promise<T>;
}

const getNews = <T>(path: string, params?: Params, signal?: AbortSignal) =>
  request<T>(buildNewsUrl(path, params), {}, signal);

const TAG_ORDER: Record<StoryTag["kind"], number> = { company: 0, tool: 1, category: 2 };

export function attachSources(stories: Story[], sources: StorySource[], tags: StoryTag[] = []): StoryWithSources[] {
  const byStory = new Map<string, StorySource[]>();
  for (const s of sources) {
    const list = byStory.get(s.story_id) ?? [];
    list.push(s);
    byStory.set(s.story_id, list);
  }
  const tagsByStory = new Map<string, StoryTag[]>();
  for (const t of tags) {
    const list = tagsByStory.get(t.story_id) ?? [];
    list.push(t);
    tagsByStory.set(t.story_id, list);
  }
  return stories.map((story) => ({
    ...story,
    sources: (byStory.get(story.id) ?? []).sort((a, b) => Number(b.is_primary) - Number(a.is_primary)),
    tags: (tagsByStory.get(story.id) ?? []).sort(
      (a, b) => TAG_ORDER[a.kind] - TAG_ORDER[b.kind] || Number(b.is_primary) - Number(a.is_primary) || a.name.localeCompare(b.name),
    ),
  }));
}

/** Filter options (only tags that have published stories). */
export async function fetchTaxonomy(signal?: AbortSignal): Promise<TaxonomyItem[]> {
  return getNews<TaxonomyItem[]>("/v1/taxonomy", {}, signal);
}

/** Where an old story id now lives after an admin merge, or null. */
export async function fetchRedirect(id: string, signal?: AbortSignal): Promise<string | null> {
  if (!isUuid(id)) return null;
  const res = await getNews<{ merged_into_story_id: string | null }>(`/v1/stories/${id}/redirect`, {}, signal);
  return res?.merged_into_story_id ?? null;
}

/** One page of the home feed, newest publisher time first. */
export async function fetchFeedPage(cursor?: FeedCursor, signal?: AbortSignal): Promise<StoryWithSources[]> {
  return getNews<StoryWithSources[]>(
    "/v1/feed",
    {
      limit: PAGE_SIZE,
      cursor_t: cursor?.t,
      cursor_id: cursor?.id,
    },
    signal,
  );
}

/** Newest story id/time, used to detect new stories without refetching the whole feed. */
export async function fetchLatestMarker(signal?: AbortSignal): Promise<Pick<Story, "id" | "first_published_at"> | null> {
  return getNews<Pick<Story, "id" | "first_published_at"> | null>("/v1/latest-marker", {}, signal);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID_RE.test(v);

/** A single published story with its sources, or null when it does not exist / is not public. */
export async function fetchStory(id: string, signal?: AbortSignal): Promise<StoryWithSources | null> {
  if (!isUuid(id)) return null;
  try {
    return await getNews<StoryWithSources>(`/v1/stories/${id}`, {}, signal);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export interface SearchParams {
  q?: string;
  from?: string;
  to?: string;
  company?: string;
  tool?: string;
  category?: string;
  limit?: number;
  offset?: number;
}

/** Full-text search, ordered by publisher time descending. */
export async function searchStories(p: SearchParams, signal?: AbortSignal): Promise<StoryWithSources[]> {
  return getNews<StoryWithSources[]>(
    "/v1/search",
    {
      q: p.q?.trim() || undefined,
      from: p.from || undefined,
      to: p.to || undefined,
      company: p.company || undefined,
      tool: p.tool || undefined,
      category: p.category || undefined,
      limit: p.limit ?? PAGE_SIZE,
      offset: p.offset ?? 0,
    },
    signal,
  );
}

/** Stories from one publisher domain, newest first. */
export async function fetchBySource(domain: string, offset = 0, limit = PAGE_SIZE, signal?: AbortSignal): Promise<StoryWithSources[]> {
  return getNews<StoryWithSources[]>(
    `/v1/sources/${encodeURIComponent(domain)}/stories`,
    { offset, limit },
    signal,
  );
}

export interface AnalyticsData {
  days: number;
  totals: {
    stories: number;
    articles: number;
    sources: number;
    companies: number;
    tools: number;
    categories: number;
    summarized: number;
    stories_24h: number;
    stories_7d: number;
  };
  daily: { date: string; count: number }[];
  by_story_type: { story_type: string; count: number }[];
  top_sources: { source_name: string; source_domain: string; count: number }[];
  top_companies: TaxonomyItem[];
  top_tools: TaxonomyItem[];
  top_categories: TaxonomyItem[];
  by_summary_model: { model: string; count: number }[];
}

/** Public aggregate analytics for the Analytics tab. */
export async function fetchAnalytics(days = 30, signal?: AbortSignal): Promise<AnalyticsData> {
  return getNews<AnalyticsData>("/v1/analytics", { days }, signal);
}

/** Row of static.social_links (shared reference data, also used by portfolio.therama.dev). */
export interface SocialLink {
  id: string;
  platform: string;
  url: string;
  display_name: string;
  sort_order: number;
}

/** Active social links from the shared "static" schema, in display order. */
export async function fetchSocialLinks(signal?: AbortSignal): Promise<SocialLink[]> {
  const qs = "select=id%2Cplatform%2Curl%2Cdisplay_name%2Csort_order&is_active=eq.true&order=sort_order.asc";
  const rows = await request<SocialLink[]>(
    `${STATIC_API_URL}/rest/v1/social_links?${qs}`,
    { headers: { apikey: STATIC_API_KEY, "Accept-Profile": "static" } },
    signal,
  );
  return rows.filter((r) => /^https?:\/\//i.test(r.url));
}
