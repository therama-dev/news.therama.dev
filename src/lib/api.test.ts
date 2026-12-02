import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, attachSources, buildNewsUrl, fetchAnalytics, fetchFeedPage, fetchRedirect, fetchSocialLinks, fetchStory, searchStories } from "@/lib/api";
import type { Story, StorySource } from "@/types/news";

const story = (id: string, t: string | null): Story => ({
  id, headline: `H ${id}`, description: null, summary: null, story_type: "news", importance_score: null,
  first_published_at: t, last_updated_at: t, source_count: 1,
});
const source = (story_id: string, is_primary = true): StorySource => ({
  story_id, article_id: `a-${story_id}-${is_primary}`, title: "t", original_url: "https://x.test/a", author: null,
  published_at: null, source_id: "s", source_name: "OpenAI News", source_domain: "openai.com",
  relationship_type: "primary_coverage", is_primary,
});

function mockFetch(...bodies: unknown[]) {
  const fn = vi.fn();
  bodies.forEach((b) => fn.mockResolvedValueOnce(new Response(JSON.stringify(b), { status: 200 })));
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("buildNewsUrl", () => {
  it("encodes params and drops empty ones", () => {
    const url = buildNewsUrl("/v1/feed", { limit: 20, cursor_t: undefined, q: "" });
    expect(url).toBe("https://news-api.therama.dev/v1/feed?limit=20");
  });
});

describe("fetchFeedPage", () => {
  it("fetches /v1/feed with keyset cursor params in a single call", async () => {
    const f = mockFetch([{ ...story("1", "2026-11-20T10:00:00Z"), sources: [source("1")], tags: [] }]);
    const page = await fetchFeedPage({ t: "2026-11-21T00:00:00Z", id: "z" });
    expect(f).toHaveBeenCalledTimes(1);
    const [url] = f.mock.calls[0];
    expect(url).toContain("/v1/feed?");
    expect(decodeURIComponent(url)).toContain("cursor_t=2026-11-21T00:00:00Z");
    expect(decodeURIComponent(url)).toContain("cursor_id=z");
    expect(page.map((s) => [s.id, s.sources.length])).toEqual([["1", 1]]);
  });
});

describe("fetchStory", () => {
  it("returns null for non-uuid ids without calling the API", async () => {
    const f = mockFetch();
    expect(await fetchStory("not-a-uuid")).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it("follows merged-story redirects", async () => {
    const f = mockFetch({ merged_into_story_id: "22222222-2222-2222-2222-222222222222" });
    expect(await fetchRedirect("11111111-1111-1111-1111-111111111111")).toBe("22222222-2222-2222-2222-222222222222");
    expect(f.mock.calls[0][0]).toContain("/v1/stories/11111111-1111-1111-1111-111111111111/redirect");
    expect(await fetchRedirect("nope")).toBeNull();
  });
  it("returns null when the story returns 404", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not found", { status: 404 })));
    expect(await fetchStory("11111111-1111-1111-1111-111111111111")).toBeNull();
  });
});

describe("searchStories", () => {
  it("queries /v1/search with trimmed query and filter params", async () => {
    const f = mockFetch([{ ...story("new", "2026-11-20T00:00:00Z"), sources: [], tags: [] }]);
    const res = await searchStories({ q: " openai ", limit: 20, offset: 0, company: "openai", category: "research" });
    const [url] = f.mock.calls[0];
    expect(url).toContain("/v1/search?");
    expect(decodeURIComponent(url)).toContain("q=openai");
    expect(decodeURIComponent(url)).toContain("company=openai");
    expect(decodeURIComponent(url)).toContain("category=research");
    expect(res.map((s) => s.id)).toEqual(["new"]);
  });
});

describe("errors", () => {
  it("wraps HTTP errors in ApiError with status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 503 })));
    await expect(fetchFeedPage()).rejects.toMatchObject({ name: "ApiError", status: 503 });
  });
  it("maps network failures to ApiError(0)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = await fetchFeedPage().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
  });
});

describe("attachSources", () => {
  it("puts the primary source first", () => {
    const [s] = attachSources([story("1", null)], [source("1", false), source("1", true)]);
    expect(s.sources.map((x) => x.is_primary)).toEqual([true, false]);
  });
});

describe("fetchSocialLinks", () => {
  it("reads active links from the static profile in order and drops non-http urls", async () => {
    const f = mockFetch([
      { id: "1", platform: "github", url: "https://github.com/ramaeon", display_name: "GitHub", sort_order: 1 },
      { id: "2", platform: "bad", url: "javascript:alert(1)", display_name: "Bad", sort_order: 2 },
    ]);
    const links = await fetchSocialLinks();
    const [url, init] = f.mock.calls[0];
    expect(init.headers["Accept-Profile"]).toBe("static");
    expect(decodeURIComponent(url)).toContain("is_active=eq.true");
    expect(decodeURIComponent(url)).toContain("order=sort_order.asc");
    expect(links.map((l) => l.display_name)).toEqual(["GitHub"]);
  });
});

describe("fetchAnalytics", () => {
  it("requests /v1/analytics with days parameter", async () => {
    const f = mockFetch({ days: 7, totals: { stories: 10 } });
    const res = await fetchAnalytics(7);
    expect(f.mock.calls[0][0]).toBe("https://news-api.therama.dev/v1/analytics?days=7");
    expect(res.days).toBe(7);
  });
});
