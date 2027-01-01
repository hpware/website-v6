import { postPath } from "../lib/posts";
import { postLocale } from "../lib/postLocale";
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { api } from "../../convex/_generated/api";
import { locales } from "../i18n";
import { allProjects } from "../lib/projects";
import { archivePath, reports } from "../lib/zeroDay";

type SitemapEntry = {
  url: string;
  lastmod?: Date;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
};

function xmlEscape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function renderSitemap(entries: SitemapEntry[]) {
  const urls = entries
    .map((entry) => {
      const lastmod = entry.lastmod
        ? `<lastmod>${entry.lastmod.toISOString()}</lastmod>`
        : "";
      const changefreq = entry.changefreq
        ? `<changefreq>${entry.changefreq}</changefreq>`
        : "";
      const priority = entry.priority ? `<priority>${entry.priority.toFixed(1)}</priority>` : "";

      return `  <url><loc>${xmlEscape(entry.url)}</loc>${lastmod}${changefreq}${priority}</url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
}

export const GET: APIRoute = async ({ site }) => {
  const absoluteUrl = (path: string) => new URL(path, site).href;
  const entries: SitemapEntry[] = locales.flatMap((locale) => [
    {
      url: absoluteUrl(`/${locale}/`),
      changefreq: "weekly" as const,
      priority: 1.0,
    },
    {
      url: absoluteUrl(`/${locale}/blog/`),
      changefreq: "weekly" as const,
      priority: 0.8,
    },
    {
      url: absoluteUrl(`/${locale}/abuse/`),
      changefreq: "yearly" as const,
      priority: 0.5,
    },
    {
      url: absoluteUrl(`/${locale}/contributions/`),
      changefreq: "monthly" as const,
      priority: 0.8,
    },
    {
      url: absoluteUrl(`/${locale}/learning/`),
      changefreq: "monthly" as const,
      priority: 0.8,
    },
    {
      url: absoluteUrl(`/${locale}/projects/`),
      changefreq: "monthly" as const,
      priority: 0.8,
    },
    {
      url: absoluteUrl(`/${locale}/tokens/`),
      changefreq: "daily" as const,
      priority: 0.5,
    },
    {
      url: absoluteUrl(`/${locale}/data/nameservers/`),
      changefreq: "daily" as const,
      priority: 0.5,
    },
    {
      url: absoluteUrl(`/${locale}/slopblock/`),
      changefreq: "weekly" as const,
      priority: 0.5,
    },
    {
      url: absoluteUrl(`/${locale}/slopblock/submit`),
      changefreq: "yearly" as const,
      priority: 0.4,
    },
  ]);

  for (const locale of locales) {
    const root = `/${locale}${archivePath}`;
    entries.push({ url: absoluteUrl(root) });
    for (const { id } of reports) entries.push({ url: absoluteUrl(root + id + "/") });
  }

  for (const collection of ["blog", "food"] as const) {
    const posts = await getCollection(collection, ({ data }) => data.status === "published");
    for (const post of posts) {
      entries.push({
        url: absoluteUrl(`/${postLocale(post.body)}${postPath(post)}`),
        lastmod: post.data.updatedDate ?? post.data.pubDate,
      });
    }
  }

  entries.push(
    ...locales.flatMap((locale) =>
      allProjects.map((project) => ({
        url: absoluteUrl(`/${locale}/project/${project.slug}/`),
        changefreq: "yearly" as const,
        priority: 0.5,
      })),
    ),
  );

  try {
    const { convex } = await import("../lib/convex");
    const pages = await convex.query(api.pages.listPublished, {});
    entries.push(
      ...locales.flatMap((locale) =>
        pages.map((page) => ({
          url: absoluteUrl(`/${locale}/pages/${page.slug}/`),
          lastmod: new Date(page.updated_at),
          changefreq: "monthly" as const,
          priority: 0.6,
        })),
      ),
    );
  } catch {
    // Keep the sitemap buildable even when Convex is unavailable locally.
  }

  return new Response(renderSitemap(entries), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
};
