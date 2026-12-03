// Projects data for the bookshelf (/projects/) and each project's page (/project/[slug]/).
import data from "../data/projects.json";
import type {
    ContributionItem,
    ContributionSection,
} from "./contributions";

export const projectSections = data as ContributionSection[];

export const allProjects: ContributionItem[] = projectSections.flatMap(
    (section) => section.items,
);

// A small stable hash so each book keeps its colour between builds.
function hash(text: string) {
    let value = 0;
    for (const char of text) value = (value * 31 + char.codePointAt(0)!) >>> 0;
    return value;
}

/** Hue (0-360) of a project's book cover, picked from its slug. */
export function bookHue(slug: string) {
    return (hash(slug) % 12) * 30;
}
