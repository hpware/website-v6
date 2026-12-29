import { getCollection } from "astro:content";

export async function getAchievements() {
    const entries = await getCollection("achievements", ({ data }) => data.status === "published");
    return entries.sort((a, b) =>
        b.data.year - a.data.year || a.data.order - b.data.order || a.id.localeCompare(b.id),
    );
}
