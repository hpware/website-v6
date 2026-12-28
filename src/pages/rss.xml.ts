import { postLocale } from "../lib/postLocale";
import { postPath, publishedPosts } from "../lib/posts";
import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { SITE_DESCRIPTION, SITE_NAME } from "../consts";

// The feed is generated at build time from the content collections.
export const prerender = true;

export const GET: APIRoute = async (context) => {
  const posts = await publishedPosts();
  return rss({
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    site: context.site ?? new URL(context.url).origin,
    items: posts.map((post) => ({
      ...post.data,
      link: `/${postLocale(post.body)}${postPath(post)}`,
    })),
  });
};
