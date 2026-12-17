import { postLocale } from "../lib/postLocale";
import { getCollection } from "astro:content";
import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { SITE_DESCRIPTION, SITE_NAME } from "../consts";

export const GET: APIRoute = async (context) => {
  const posts = await getCollection(
    "blog",
    ({ data }) => data.status === "published",
  );
  return rss({
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    site: context.site ?? new URL(context.url).origin,
    items: posts.map((post) => ({
      ...post.data,
      link: `/${postLocale(post.body)}/blog/${post.id}/`,
    })),
  });
};
