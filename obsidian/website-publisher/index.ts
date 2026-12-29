import { websiteSchemas } from "../../src/lib/websiteSchema.ts";
import type { TFile, Vault } from "obsidian";
import { folderOf, kindOf, safeName } from "./collections.ts";
import { imageFile, references, resolveImage, split } from "./images.ts";

const normalize = (value: string) => value.normalize("NFKC").toLowerCase();
const hash = async (bytes: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))
    .map(byte => byte.toString(16).padStart(2, "0")).join("");

export interface Result {
    name: string;
    title: string;
    status: string;
    kind: string;
    active: boolean;
    text: string;
    updated: number;
    error?: string;
}

function describe(name: string, raw: string, updated: number, parse: (yaml: string) => unknown) {
    let title = name.split("/").pop()!.slice(0, -3);
    let status = "draft";
    let active = false;
    let images: string[] = [];
    let error: string | undefined;
    const kind = kindOf(name);
    try {
        const note = split(raw, parse);
        const fields = note.fields;
        if (typeof fields.title === "string" && fields.title.trim()) title = fields.title.trim();
        const folder = folderOf(name);
        if (!folder) status = "local";
        else {
            if (fields.status != null && typeof fields.status !== "string") throw new Error("Invalid status");
            if (typeof fields.status === "string") status = fields.status;
            if (!["published", "draft", "archived"].includes(status)) throw new Error("Invalid status");
            if (status !== "draft" && !safeName.test(name.slice(name.indexOf("/") + 1)))
                throw new Error("Use a lowercase filename with letters, digits, hyphens or underscores");
            if (status === "published") {
                const result = websiteSchemas[folder].safeParse(fields);
                if (!result.success) throw new Error("Invalid " + result.error.issues.map(i => i.path.join(".")).join(", "));
            }
            images = references(name, note);
        }
        active = (kind === "project" || kind === "contribution") && status !== "archived"
            && fields.isUnmaintained !== true && Array.isArray(fields.categories)
            && fields.categories.some(c => normalize(String(c)) === "working on");
    } catch (cause) {
        error = cause instanceof Error ? cause.message : "Invalid note";
        status = "error";
    }
    return { name, title, status, kind, active, updated, images, error, text: normalize(name + "\n" + raw) };
}

export function search(notes: Result[], query: string) {
    const terms = normalize(query).match(/(?:[^\s"]+|"[^"]*")+/g)?.map(s => s.replaceAll('"', "")) ?? [];
    return notes.filter(note => terms.every(term => {
        if (term.startsWith("status:")) return note.status === term.slice(7);
        if (term.startsWith("type:")) return note.kind === term.slice(5);
        if (term.startsWith("path:")) return normalize(note.name).includes(term.slice(5));
        if (term === "is:active") return note.active;
        return note.text.includes(term);
    }));
}

type Entry = ReturnType<typeof describe> & { digest: string };
type Cache<T> = Map<string, { file: TFile; version: string; value: Promise<T> }>;

// Cache in memory only. File events invalidate even same-size edits with identical timestamps.
function cached<T>(cache: Cache<T>, file: TFile, read: () => Promise<T>) {
    const { path, stat } = file;
    const version = stat.mtime + ":" + stat.size;
    const hit = cache.get(path);
    if (hit?.file === file && hit.version === version) return hit.value;
    const value = read().catch(error => {
        if (cache.get(path)?.value === value) cache.delete(path);
        throw error;
    });
    cache.set(path, { file, version, value });
    return value;
}

export class WebsiteIndex {
    private notes: Cache<Entry> = new Map();
    private images: Cache<string> = new Map();
    private revision = 0;
    private pending?: Promise<Entry[]>;
    private vault: Vault;
    private parse: (yaml: string) => unknown;

    constructor(vault: Vault, parse: (yaml: string) => unknown) {
        this.vault = vault;
        this.parse = parse;
    }

    invalidate(path: string, folder = false) {
        if (!folder && !path.startsWith("Website/") && !imageFile.test(path)) return;
        this.pending = undefined;
        this.notes.delete(path);
        this.images.delete(path);
        if (folder) {
            for (const cache of [this.notes, this.images]) {
                for (const key of cache.keys()) if (key.startsWith(path + "/")) cache.delete(key);
            }
        }
        this.revision++;
    }

    private async read(file: TFile) {
        const name = file.path.slice("Website/".length);
        const updated = file.stat.mtime;
        return cached(this.notes, file, async () => {
            const bytes = await this.vault.readBinary(file);
            return { ...describe(name, new TextDecoder().decode(bytes), updated, this.parse), digest: await hash(bytes) };
        });
    }

    entries(): Promise<Entry[]> {
        if (!this.pending) {
            const request: Promise<Entry[]> = this.collect(false).then(
                items => this.pending === request ? items : this.entries(),
                error => {
                    if (this.pending !== request) return this.entries();
                    this.pending = undefined;
                    throw error;
                },
            );
            this.pending = request;
        }
        return this.pending;
    }

    private async collect(forPublish: boolean): Promise<Entry[]> {
        const files = this.vault.getMarkdownFiles().filter(file =>
            file.path.startsWith("Website/") && (!forPublish || folderOf(file.path.slice(8))));
        const entries: Entry[] = [];
        // Limit simultaneous mobile file reads, including on a cold start.
        for (let i = 0; i < files.length; i += 8) {
            entries.push(...await Promise.all(files.slice(i, i + 8).map(file => this.read(file))));
        }
        return entries.sort((a, b) => b.updated - a.updated || a.name.localeCompare(b.name));
    }

    async snapshot() {
        const revision = this.revision;
        const entries = await this.collect(true);
        const images = new Map<string, TFile>();
        if (entries.some(note => note.images.length)) {
            for (const file of this.vault.getFiles()) if (imageFile.test(file.path)) images.set(file.path, file);
        }
        const paths = new Set(images.keys());
        const selected = new Set<TFile>();
        const lines: string[] = [];
        const posts = new Set<string>();
        const sections = new Set(entries.filter(n => n.kind === "section" && n.status === "published")
            .map(n => n.name.split("/")[1]));
        for (const note of entries) {
            if (note.error) throw new Error(note.name + " — " + note.error);
            if (note.status === "published" && (note.kind === "food" || note.kind === "blog")) {
                const slug = note.name.split("/")[1];
                if (posts.has(slug)) throw new Error("Blog and Food share a URL. Rename one copy of " + slug);
                posts.add(slug);
            }
            if (note.status === "published" && (note.kind === "project" || note.kind === "contribution")
                && !sections.has(note.name.split("/")[1])) throw new Error(note.name + " — missing published section.md");
            lines.push(note.name + ":" + note.digest);
            for (const raw of note.images) {
                const path = resolveImage(raw, note.name, paths);
                const image = path && images.get(path);
                if (!image) throw new Error(note.name + " — missing image: " + raw);
                selected.add(image);
            }
        }
        for (const image of selected) {
            const digest = await cached(this.images, image, async () => hash(await this.vault.readBinary(image)));
            lines.push("@" + image.path + ":" + digest);
        }
        const digest = await hash(new TextEncoder().encode(lines.sort().join("\n")).buffer);
        if (this.revision !== revision) throw new Error("Files changed while checking. Publish again after sync finishes.");
        return digest;
    }
}
