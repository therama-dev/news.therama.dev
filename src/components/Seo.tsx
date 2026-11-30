import { Helmet } from "react-helmet-async";

const SITE = "AI News";
const ORIGIN = "https://news.therama.dev";

export function Seo({ title, description, path, image }: { title?: string; description?: string | null; path?: string; image?: string | null }) {
  const full = title ? `${title} | ${SITE}` : `${SITE}: the latest artificial intelligence news`;
  const desc = description || "The latest AI news from official AI company blogs and tech publications, with links to every original source.";
  return (
    <Helmet>
      <title>{full}</title>
      <meta name="description" content={desc} />
      <meta property="og:title" content={title || SITE} />
      <meta property="og:description" content={desc} />
      <meta property="og:type" content={path?.startsWith("/article/") ? "article" : "website"} />
      {image && /^https:\/\//i.test(image) && <meta property="og:image" content={image} />}
      {image && /^https:\/\//i.test(image) && <meta property="og:image:alt" content={title || SITE} />}
      {image && /^https:\/\//i.test(image) && <meta name="twitter:image" content={image} />}
      <meta name="twitter:card" content="summary_large_image" />
      {path !== undefined && <link rel="canonical" href={`${ORIGIN}${path}`} />}
      {path !== undefined && <meta property="og:url" content={`${ORIGIN}${path}`} />}
    </Helmet>
  );
}
