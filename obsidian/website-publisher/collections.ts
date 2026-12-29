// Paths are relative to Website/. Search can see other Markdown, publishing cannot.
export const folders = ["Blog", "Food", "Achievements", "Contributions"] as const;
export type Folder = typeof folders[number];

export function folderOf(name: string): Folder | undefined {
    const parts = name.split("/");
    return folders.find(folder =>
        parts[0] === folder && parts.length === (folder === "Contributions" ? 3 : 2) &&
        parts.every(part => part && !part.startsWith(".")) && /\.md$/i.test(name)
    );
}

export function kindOf(name: string) {
    const folder = folderOf(name);
    if (folder === "Achievements") return "achievement";
    if (folder === "Contributions") {
        if (name.endsWith("/section.md")) return "section";
        return name.startsWith("Contributions/projects/") ? "project" : "contribution";
    }
    return folder?.toLowerCase() ?? "other";
}

export const safeName = /^(?:[a-z0-9][a-z0-9_-]*\/)?[a-z0-9][a-z0-9_-]*\.md$/;

export function draft(kind: "blog" | "food" | "project" | "achievement" | "contribution", group?: string) {
    const today = new Date();
    const year = today.getFullYear();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    const post = `description: ""\npubDate: ${today.toISOString().slice(0, 10)}`;
    const project = "categories: []\nlinks: []\nisUnmaintained: false\norder: 0";
    switch (kind) {
        case "blog": return { folder: "Blog", fields: post };
        case "food": return { folder: "Food", fields: post + '\nrating: 0\nlocation: ""\npriceRange: ""' };
        case "achievement": return { folder: "Achievements", fields: `year: ${year}\nicon: award\norder: 0` };
        case "project": return { folder: "Contributions/projects", fields: project };
        case "contribution":
            if (!group || !/^[a-z0-9][a-z0-9_-]*$/.test(group)) throw new Error("Choose a contribution section.");
            return { folder: "Contributions/" + group, fields: project };
    }
}
