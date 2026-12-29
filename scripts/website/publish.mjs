import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { folders } from "../../obsidian/website-publisher/collections.ts";
import { changes } from "./content.mjs";

const baseline = "refs/website/last";
const remote = "refs/website/master";
const managed = folders.map(folder => "src/content/" + folder.toLowerCase() + "/");

// Read Markdown in one Git process. Image bytes are only needed for legacy image comparisons.
function readNotes(git, base, paths) {
    const notes = [...paths].filter(path => path.endsWith(".md") && managed.some(prefix => path.startsWith(prefix)));
    const result = new Map();
    if (!notes.length) return result;
    const input = notes.map(path => base + ":" + path + "\0").join("");
    const batch = git(["cat-file", "--batch", "-z"], input);
    let offset = 0;
    for (const path of notes) {
        const newline = batch.indexOf(10, offset);
        const header = batch.toString("ascii", offset, newline);
        if (!/^[a-f0-9]+ blob \d+$/.test(header)) throw new Error("Could not read " + path);
        const end = newline + 1 + Number(header.split(" ")[2]);
        result.set(path, batch.subarray(newline + 1, end));
        offset = end + 1;
    }
    return result;
}

// A private temporary index keeps both the checkout and its staging area untouched.
export function publish(files, cwd, checkRequest) {
    const dir = mkdtempSync(join(tmpdir(), "website-index-"));
    const git = (args, input) => execFileSync("git", args, {
        cwd, input, timeout: 60_000, maxBuffer: 20 * 1024 * 1024,
        env: { ...process.env, GIT_INDEX_FILE: join(dir, "index"), GIT_TERMINAL_PROMPT: "0" },
        stdio: ["pipe", "pipe", "pipe"],
    });
    const rev = ref => git(["rev-parse", "--verify", ref]).toString().trim();
    try {
        git(["fetch", "--no-tags", "origin", "refs/heads/master:" + remote]);
        const base = rev(remote);
        const last = rev(baseline);
        const entries = git(["ls-tree", "-r", "--name-only", "-z", base, "src/content", "src/assets", "src/lib/websiteSchema.ts"]);
        const paths = new Set(entries.toString().split("\0"));
        if (!paths.has("src/lib/websiteSchema.ts"))
            throw new Error("Merge the Website Publisher setup PR first.");
        const notes = readNotes(git, base, paths);
        const edits = changes(files, path => notes.get(path) ?? (paths.has(path) ? git(["show", base + ":" + path]) : null),
            path => paths.has(path));
        for (const [path, data] of edits) {
            const post = /^src\/content\/(blog|food)\/(.+)\.md$/.exec(path);
            if (!data || !post) continue;
            const other = "src/content/" + (post[1] === "blog" ? "food" : "blog") + "/" + post[2];
            if ([".md", ".mdx"].some(ext => paths.has(other + ext) && edits.get(other + ext) !== null))
                throw new Error("Blog and Food share a URL. Rename " + path);
        }
        if (!edits.size) return "No published changes.";
        const changed = git(["diff", "--name-only", "-z", last, base, "--", "src/content"]).toString().split("\0");
        for (const path of changed) {
            if (managed.some(prefix => path.startsWith(prefix))) throw new Error("Changed on GitHub. Reconcile before publishing " + path);
        }
        git(["read-tree", base]);
        for (const [path, data] of edits) {
            if (data === null) git(["update-index", "--force-remove", "--", path]);
            else {
                const blob = git(["hash-object", "-w", "--stdin"], data).toString().trim();
                git(["update-index", "--add", "--cacheinfo", "100644", blob, path]);
            }
        }
        const tree = git(["write-tree"]).toString().trim();
        const commit = git(["commit-tree", tree, "-p", base, "-m", "Update website from Obsidian"]).toString().trim();
        checkRequest();
        git(["push", "origin", commit + ":refs/heads/master"]);
        git(["update-ref", baseline, commit, last]);
        return "Pushed " + commit.slice(0, 8) + " to master. Check Vercel for deployment.";
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}
