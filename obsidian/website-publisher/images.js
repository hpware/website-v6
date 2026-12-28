// Shared by Obsidian and the publisher so the request covers exactly the same images.
export const imageFile = /\.(png|jpe?g|gif|webp|avif)$/i;

export function split(text, parse) {
    const normalized = text.replaceAll("\r\n", "\n");
    const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized);
    return match ? { fields: parse(match[1]), body: normalized.slice(match[0].length) }
        : { fields: {}, body: normalized };
}

export function resolveImage(raw, note, paths) {
    const target = decodeURIComponent(raw.trim().replace(/^!?\[\[([^|\]]+).*\]\]$/, "$1"));
    if (!imageFile.test(target)) throw new Error("Unsupported image: " + target);
    const parts = ("Website/" + note).split("/").slice(0, -1);
    for (const part of target.split("/")) {
        if (part === "..") {
            if (!parts.length) throw new Error("Path outside vault");
            parts.pop();
        } else if (part !== "." && part) parts.push(part);
    }
    for (const path of [parts.join("/"), target]) if (paths.has(path)) return path;
    const matches = [...paths].filter(path => path.endsWith("/" + target));
    if (matches.length > 1) throw new Error("Use a full vault path for " + target);
    return matches[0];
}

// Skip fenced blocks and inline code so image syntax in a tutorial stays literal.
export function rewriteImages(body, asset) {
    const token = /^(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?^(?:`{3,}|~{3,})[ \t]*$|`+[^`\n]*`+|!\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]|!\[([^\]\n]*)\]\((<[^>\n]+>|(?:[^()\n]|\([^()\n]*\))+)\)/gm;
    return body.replace(token, (all, wiki, caption, alt, link) => {
        if (!wiki && !link) return all;
        const path = wiki ?? link.replace(/^<|>$/g, "").replace(/\s+"[^"]*"$/, "");
        if (/^(https?:\/\/|\/)/i.test(path)) return all;
        const label = alt ?? (/^\d+(x\d+)?$/.test(caption) ? "" : caption ?? "");
        return "![" + label + "](" + asset(path) + ")";
    });
}

export function references(name, { fields, body }) {
    const paths = [];
    if (fields?.status === "published") {
        if (name.startsWith("Blog/") && fields.heroImage) paths.push(fields.heroImage);
        rewriteImages(body, raw => paths.push(raw));
    }
    return paths;
}
