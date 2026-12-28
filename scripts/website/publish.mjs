import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { changes } from "./content.mjs";

const baseline = "refs/website/last";
const remote = "refs/website/master";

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
        const entries = git(["ls-tree", "-r", "--name-only", "-z", base, "src/content", "src/assets"]);
        const paths = new Set(entries.toString().split("\0"));
        if (!paths.has("src/content/contributions/projects/section.md"))
            throw new Error("Merge the Website Publisher setup PR first.");
        const edits = changes(files, path => paths.has(path) ? git(["show", base + ":" + path]) : null);
        if (!edits.size) return "No published changes.";
        const changed = git(["diff", "--name-only", "-z", last, base, "--", "src/content"]).toString().split("\0");
        for (const path of changed) {
            if (/^src\/content\/(blog|contributions|achievements)\//.test(path)) throw new Error("Changed on GitHub. Reconcile before publishing " + path);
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
