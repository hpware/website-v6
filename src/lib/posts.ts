import { getCollection, type CollectionEntry } from "astro:content";
import { tagLabels, postTags, type Tag } from "../data/postTags";

export type Post = CollectionEntry<"blog" | "food">;

/** Every published blog post and food review, newest first. */
export async function publishedPosts(): Promise<Post[]> {
    const [blog, food] = await Promise.all([
        getCollection("blog", ({ data }) => data.status === "published"),
        getCollection("food", ({ data }) => data.status === "published"),
    ]);
    return [...blog, ...food].sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export const postPath = (post: Post) => `/blog/${post.id}/`;

export const tagOf = (post: Post): Tag | undefined =>
    post.collection === "food" ? "food" : post.data.tag ?? postTags[post.id];

export function postSearchText(post: Post) {
    const tag = tagOf(post);
    const food = post.collection === "food" ? [post.data.location, post.data.priceRange, post.data.rating] : [];
    return [post.data.title, post.data.description, tag, tag && tagLabels[tag], ...food, post.body].join(" ");
}

/** The start of a post as plain text, without headings, code, images and bare links. */
export const excerpt = (post: Post) =>
    (post.body ?? "")
        .replace(/```[\s\S]*?```|^#+ .*$|!\[[^\]]*\]\([^)]*\)|<[^>]+>/gm, " ")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/https?:\/\/\S+|[*`>|]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 400);
