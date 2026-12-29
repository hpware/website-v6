import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, lstatSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { parse, stringify } from "yaml";
import { websiteSchemas } from "../../src/lib/websiteSchema.ts";

import { folderOf, folders, safeName } from "../../obsidian/website-publisher/collections.ts";
import { imageFile, references, resolveImage, rewriteImages, split as parseNote } from "../../obsidian/website-publisher/images.ts";

const hash = data => createHash("sha256").update(data).digest("hex");
const split = bytes => parseNote(bytes.toString(), text => parse(text, { maxAliasCount: 0 }));

export function snapshot(root) {
    const files = new Map();
    function folder(path, sections = false) {
        const dir = join(root, path);
        if (!lstatSync(dir).isDirectory()) throw new Error("Expected folder " + path);
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.startsWith(".")) continue;
            const name = path + "/" + entry.name;
            if (entry.isSymbolicLink()) throw new Error("Unexpected symlink " + name);
            if (sections) {
                if (entry.isDirectory()) folder(name);
                continue;
            }
            if (!entry.isFile() || !/\.md$/i.test(entry.name)) continue;
            files.set(name, readFileSync(join(root, name)));
        }
    }
    for (const name of folders) {
        if (existsSync(join(root, name))) folder(name, name === "Contributions");
    }
    const vault = dirname(root);
    const images = new Set();
    function index(dir) {
        for (const item of readdirSync(join(vault, dir), { withFileTypes: true })) {
            if (item.name.startsWith(".") || item.isSymbolicLink()) continue;
            const path = join(dir, item.name);
            if (item.isDirectory()) index(path);
            else if (item.isFile() && imageFile.test(path)) images.add(path);
        }
    }
    const notes = [...files].map(([name, bytes]) => {
        try { return [name, references(name, split(bytes))]; }
        catch (error) { throw new Error(name + " — " + error.message, { cause: error }); }
    });
    if (notes.some(([, refs]) => refs.length)) index("");
    for (const [name, refs] of notes) {
        for (const raw of refs) {
            const path = resolveImage(raw, name, images);
            if (path && !files.has("@" + path)) files.set("@" + path, readFileSync(join(vault, path)));
        }
    }
    const lines = Array.from(files, ([path, data]) => path + ":" + hash(data));
    return { files, digest: hash(lines.sort().join("\n")) };
}

// Only explicit publication can add content. Only explicit archival can remove it.
export function changes(files, existing, exists = path => Boolean(existing(path))) {
    const edits = new Map();
    const images = new Set([...files.keys()].filter(key => key.startsWith("@")).map(key => key.slice(1)));
    const sections = new Set();
    const needed = new Set();
    const assets = new Map();
    const posts = new Set();
    for (const [name, bytes] of files) {
        if (name.startsWith("@")) continue;
        try {
            const { fields, body } = split(bytes);
            if (fields?.status == null || fields.status === "draft") continue;
            const folder = folderOf(name);
            const post = folder === "Blog" || folder === "Food";
            const contribution = folder === "Contributions";
            if (!folder || !safeName.test(name.slice(name.indexOf("/") + 1)))
                throw new Error("Use lowercase letters, numbers, hyphens or underscores in the filename.");
            const path = "src/content/" + name[0].toLowerCase() + name.slice(1);
            const previous = existing(path);
            if (fields.status === "archived") {
                if (previous) edits.set(path, null);
                continue;
            }
            const schema = websiteSchemas[folder];
            if (post) {
                const slug = name.split("/")[1];
                if (posts.has(slug)) throw new Error("Blog and Food share a URL. Rename one copy of " + slug);
                posts.add(slug);
            }
            const valid = schema.safeParse(fields);
            if (!valid.success) throw new Error("Invalid " + valid.error.issues.map(i => i.path.join(".")).join(", "));
            if (contribution) {
                const group = name.split("/")[1];
                (name.endsWith("/section.md") ? sections : needed).add(group);
            }
            const data = Object.fromEntries(Object.keys(schema.shape)
                .filter(key => Object.hasOwn(fields, key)).map(key => [key, fields[key]]));
            function asset(raw) {
                const path = resolveImage(raw, name, images);
                if (!path) throw new Error("Missing image: " + raw);
                if (assets.has(path)) return assets.get(path);
                const content = files.get("@" + path);
                const file = path.split("/").pop();
                if (/^[\w.-]+$/.test(file)) {
                    for (const folder of ["blog/", ""]) {
                        const old = folder + file;
                        if (existing("src/assets/" + old)?.equals(content)) return old;
                    }
                }
                const dest = "website/" + hash(content) + "." + file.split(".").pop().toLowerCase();
                assets.set(path, dest);
                if (!exists("src/assets/" + dest)) edits.set("src/assets/" + dest, content);
                return dest;
            }
            const prefix = contribution ? "../../../assets/" : "../../assets/";
            if (post && fields.heroImage) data.heroImage = prefix + asset(fields.heroImage);
            const markdown = rewriteImages(body, raw => prefix + asset(raw));
            if (previous) {
                const old = split(previous);
                if (post) old.fields.status ??= "published";
                if (old.body === markdown && isDeepStrictEqual(old.fields, data)) continue;
            }
            edits.set(path, Buffer.from("---\n" + stringify(data, { lineWidth: 0 }) + "---\n" + markdown));
        } catch (error) {
            throw new Error(name + " — " + error.message, { cause: error });
        }
    }
    for (const group of needed) {
        if (!sections.has(group)) throw new Error("Missing published section.md in " + group);
    }
    return edits;
}
