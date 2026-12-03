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

// Spine colours: dark enough for white text in both themes.
const spineColors = [
    "#7c2d12",
    "#1e3a8a",
    "#14532d",
    "#581c87",
    "#854d0e",
    "#0f766e",
    "#9f1239",
    "#334155",
    "#3f6212",
    "#155e75",
];

// A small stable hash so each book keeps its look between builds.
function hash(text: string) {
    let value = 0;
    for (const char of text) value = (value * 31 + char.codePointAt(0)!) >>> 0;
    return value;
}

/** Colour and size of a project's book, picked from its slug. */
export function bookLook(slug: string) {
    const value = hash(slug);
    return {
        color: spineColors[value % spineColors.length],
        height: 11 + (value % 5), // rem
        width: 2.75 + ((value >> 4) % 4) * 0.25, // rem
    };
}
