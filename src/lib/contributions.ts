import { getCollection } from "astro:content";

export async function getContributions() {
    const entries = (await getCollection("contributions", ({ data }) => data.status === "published"))
        .sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id));

    return entries.filter(entry => entry.id.endsWith("/section")).map(section => {
        const id = section.id.split("/")[0];
        const items = entries
            .filter(entry => entry.id.startsWith(id + "/") && entry !== section)
            .map(entry => ({
                ...entry.data,
                entry,
                slug: entry.data.anchor ?? entry.id.split("/")[1],
                description: entry.body?.trim() ?? "",
            }));
        return { id, title: section.data.title, description: section.body?.trim() ?? "", items, entry: section };
    });
}
