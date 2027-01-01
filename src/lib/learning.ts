import { getCollection, getEntry } from "astro:content";
import { localizedPath, type Locale } from "../i18n";
import { postPath, tagOf } from "./posts";

/** Learning notes with a published write-up, newest first. */
export async function publishedLessons(locale: Locale) {
    const lessons = await getCollection("learning");
    const cards = await Promise.all(lessons.map(async ({ id, data }) => {
        const post = await getEntry("blog", id);
        if (post?.data.status !== "published") return;
        return {
            ...data[locale],
            date: post.data.pubDate,
            href: localizedPath(locale, postPath(post)),
            tag: tagOf(post),
        };
    }));
    return cards.filter((card) => card !== undefined)
        .sort((a, b) => b.date.getTime() - a.date.getTime());
}
