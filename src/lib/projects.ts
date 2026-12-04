// Projects data for the bookshelf (/projects/) and each project's page (/project/[slug]/).
import data from "../data/projects.json";
import english from "../locales/en/ui.json";
import type { Message } from "../i18n";
import type {
    ContributionItem,
    ContributionSection,
} from "./contributions";

// Shelf names in projects.json are zh-TW text that doubles as the translation key.
function shelfMessage(text: string): Message {
    if (!(text in english))
        throw new Error(
            `projects.json: "${text}" has no English translation in src/locales/en/ui.json`,
        );
    return text as Message;
}

export const projectSections = (data as ContributionSection[]).map((section) => ({
    ...section,
    title: shelfMessage(section.title),
    description: section.description && shelfMessage(section.description),
}));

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

/**
 * Size of a project's book: its length as a share of the shelf height (or pile
 * width) from 0.8 to 1, and its thickness in rem.
 */
export function bookSize(slug: string) {
    const value = hash(slug) >>> 4;
    return {
        length: 0.8 + (value % 5) * 0.05,
        thickness: 2.25 + ((value >>> 3) % 4) * 0.25,
    };
}
