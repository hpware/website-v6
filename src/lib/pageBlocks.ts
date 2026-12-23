// Page blocks: shared by the public renderer (PageView.astro) and the admin editor (PageEditor.tsx).
import type { Doc } from "../../convex/_generated/dataModel";
import type { PageBlock } from "../../convex/schema";

export type { PageBlock };
export type BlockType = PageBlock["type"];
export type PageLink = { label: string; href: string };

export const BLOCK_NAMES: Record<BlockType, string> = {
    hero: "Hero",
    text: "Text",
    features: "Features",
    image: "Image",
    faq: "FAQ",
    cta: "Call to action",
};

export function emptyBlock(type: BlockType): PageBlock {
    switch (type) {
        case "hero":
            return { type, title: "", subtitle: "", image: "", links: [] };
        case "text":
            return { type, markdown: "" };
        case "features":
            return { type, title: "", items: [{ title: "", body: "" }] };
        case "image":
            return { type, src: "", alt: "", caption: "" };
        case "faq":
            return { type, title: "", items: [{ question: "", answer: "" }] };
        case "cta":
            return { type, title: "", body: "", links: [{ label: "", href: "" }] };
    }
}

/** v5 landing pages' button. Stored in Chinese like every UI string and translated when rendered. */
export const LEARN_MORE = "了解更多";

/** v5 pages hold one Markdown body, optionally under a landing image. */
export function pageBlocks(page: Omit<Doc<"pages">, "draft">): PageBlock[] {
    if (page.blocks) return page.blocks;
    const text: PageBlock = { type: "text", markdown: page.markdown_content };
    if (page.page_type !== "landing" || !page.landing_image) return [text];
    return [
        {
            type: "hero",
            title: page.title,
            subtitle: "",
            image: page.landing_image,
            links: [{ label: LEARN_MORE, href: "#content" }],
        },
        text,
    ];
}

/** Only web, mail and on-site links, so a stored href can never run script. "//host" isn't on-site. */
const SAFE_HREF = /^(https?:|mailto:|\/(?![/\\])|#)/i;
// Browsers drop tabs and newlines inside URLs, which would turn "/\n/host" into "//host".
const CONTROL_OR_SPACE = /[\x00-\x20\x7f]/;

const isSafeHref = (href: string) => !CONTROL_OR_SPACE.test(href.trim()) && SAFE_HREF.test(href.trim());

export function visibleLinks(links: PageLink[]) {
    return links.filter((link) => link.label.trim() && isSafeHref(link.href));
}

export const isBadHref = (href: string) => href.trim() !== "" && !isSafeHref(href);

/** Why these blocks can't be saved, or "" if they can. */
export function blocksProblem(blocks: PageBlock[]) {
    if (blocks.length === 0) return "Add at least one block.";
    for (const block of blocks) {
        if (block.type !== "hero" && block.type !== "cta") continue;
        const bad = block.links.find((link) => isBadHref(link.href));
        if (bad) return `The link "${bad.href}" needs to start with https://, mailto:, / or #, without spaces.`;
        const missing = block.links.find((link) => link.label.trim() && !link.href.trim());
        if (missing) return `The button "${missing.label}" needs a link.`;
    }
    return "";
}

export type PageTemplate = { id: string; name: string; blocks: (title: string) => PageBlock[] };

export const TEMPLATES: PageTemplate[] = [
    {
        id: "blank",
        name: "Blank",
        blocks: () => [emptyBlock("text")],
    },
    {
        id: "product",
        name: "Product",
        blocks: (title) => [
            {
                type: "hero",
                title,
                subtitle: "One sentence on what it does and who it's for.",
                image: "",
                links: [
                    { label: "Get started", href: "#" },
                    { label: "Learn more", href: "#content" },
                ],
            },
            {
                type: "features",
                title: "Why it's good",
                items: [
                    { title: "Fast", body: "What makes it quick." },
                    { title: "Simple", body: "What makes it easy." },
                    { title: "Open", body: "What makes it trustworthy." },
                ],
            },
            {
                type: "faq",
                title: "Questions",
                items: [
                    { question: "How much does it cost?", answer: "Nothing." },
                    { question: "Where do I get help?", answer: "Send me an email." },
                ],
            },
            {
                type: "cta",
                title: "Try it today",
                body: "",
                links: [{ label: "Get started", href: "#" }],
            },
        ],
    },
    {
        id: "event",
        name: "Event",
        blocks: (title) => [
            {
                type: "hero",
                title,
                subtitle: "Date · Place",
                image: "",
                links: [{ label: "Sign up", href: "#" }],
            },
            {
                type: "text",
                markdown: "## Schedule\n\n- **10:00** Doors open\n- **10:30** Talks\n- **12:00** Lunch",
            },
            { type: "image", src: "", alt: "", caption: "" },
            {
                type: "faq",
                title: "Good to know",
                items: [{ question: "Is it free?", answer: "Yes." }],
            },
        ],
    },
    {
        id: "service",
        name: "Service",
        blocks: (title) => [
            {
                type: "hero",
                title,
                subtitle: "What you get, in one line.",
                image: "",
                links: [{ label: "Open the dashboard", href: "#" }],
            },
            {
                type: "features",
                title: "",
                items: [
                    { title: "1 CPU core", body: "" },
                    { title: "1 GB memory", body: "" },
                    { title: "IPv6 only", body: "" },
                ],
            },
            { type: "text", markdown: "## Terms\n\nNo uptime guarantee." },
            {
                type: "cta",
                title: "Something wrong?",
                body: "Report abuse or ask for help.",
                links: [{ label: "Email me", href: "mailto:" }],
            },
        ],
    },
];
