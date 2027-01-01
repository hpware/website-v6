// Projects data for the catalog (/projects/) and each project's page (/project/[slug]/).
import data from "../data/projects.json";
import english from "../locales/en/ui.json";
import type { Message } from "../i18n";
import type {
    ContributionItem,
    ContributionSection,
} from "./contributions";

// Section names in projects.json are zh-TW text that doubles as the translation key.
function sectionMessage(text: string): Message {
    if (!(text in english))
        throw new Error(
            `projects.json: "${text}" has no English translation in src/locales/en/ui.json`,
        );
    return text as Message;
}

export const projectSections = (data as ContributionSection[]).map((section) => ({
    ...section,
    title: sectionMessage(section.title),
    description: section.description && sectionMessage(section.description),
}));

export const allProjects: ContributionItem[] = projectSections.flatMap(
    (section) => section.items,
);

// projects.json has no dates, but each section lists its newest first.
const newest = (id: string, count: number) =>
    (projectSections.find((section) => section.id === id)?.items ?? [])
        .slice(0, count)
        .map((item) => ({ ...item, vibeCoded: id === "vibes" }));
export const latestProjects = [...newest("vibes", 3), ...newest("projects", 2)];

// Only the current section is split by maintenance. The others stay as they are.
export const projectGroups = projectSections.flatMap((section) =>
    section.id !== "projects"
        ? [section]
        : [
              {
                  ...section,
                  id: "maintained",
                  title: "還在維護" as const,
                  items: section.items.filter((item) => !item.isUnmaintained),
              },
              {
                  ...section,
                  id: "unmaintained",
                  title: "已停止維護" as const,
                  items: section.items.filter((item) => item.isUnmaintained),
              },
          ],
).filter((group) => group.items.length > 0);
