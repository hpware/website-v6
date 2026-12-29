import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { changes, snapshot } from "./content.mjs";
import { publish } from "./publish.mjs";

const post = Buffer.from("---\ntitle: Demo\ndescription: Example\npubDate: 2026-12-01\nstatus: published\nprivate: omit\n---\n![[demo.png]]");
const project = Buffer.from("---\ntitle: Project\nstatus: published\nlinks:\n  - Home | https://example.org\n---\n**Hello**");
const section = "Contributions/projects/section.md";

test("only published notes and referenced images reach master, even with other files staged", t => {
    const dir = mkdtempSync(join(tmpdir(), "publisher-test-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: "pipe" }).trim();
    git("init", "--bare", "remote.git");
    git("init", "-b", "master");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    git("remote", "add", "origin", "./remote.git");
    mkdirSync(join(dir, "src/content/contributions/projects"), { recursive: true });
    const header = Buffer.from("---\ntitle: Projects\nstatus: published\n---\n");
    writeFileSync(join(dir, "src/content/contributions/projects/section.md"), header);
    git("add", "src");
    git("commit", "-m", "Before setup");
    git("push", "origin", "master");
    git("update-ref", "refs/website/last", "HEAD");
    assert.throws(() => publish(new Map(), dir, () => {}), /setup PR/);
    mkdirSync(join(dir, "src/lib"));
    writeFileSync(join(dir, "src/lib/websiteSchema.ts"), "// setup marker");
    git("add", "src");
    git("commit", "-m", "Setup");
    git("push", "origin", "master");
    git("update-ref", "refs/website/last", "HEAD");
    writeFileSync(join(dir, "unrelated"), "private");
    git("add", "unrelated");
    const files = new Map([
        [section, header], ["Blog/demo.md", post], ["Contributions/projects/example.md", project],
        ["@images/demo.png", Buffer.from("published")], ["@images/private.png", Buffer.from("secret")],
        ["Blog/draft.md", Buffer.from("---\nstatus: draft\n---\nsecret")],
        ["Blog/personal.md", Buffer.from("secret")],
    ]);
    const run = () => publish(files, dir, () => {});
    assert.throws(() => publish(files, dir, () => { throw new Error("Notes changed"); }), /Notes changed/);
    assert.equal(git("--git-dir=remote.git", "rev-parse", "master"), git("rev-parse", "HEAD"));
    assert.match(run(), /Pushed/);
    assert.match(run(), /No published changes/);
    assert.equal(git("diff", "--cached", "--name-only"), "unrelated");
    const remote = (...args) => git("--git-dir=remote.git", ...args);
    const paths = remote("ls-tree", "-r", "--name-only", "master", "src/content", "src/assets").split("\n");
    assert.equal(paths.length, 4);
    assert.match(paths[0], /^src\/assets\/website\/\w+\.png$/);
    assert.equal(remote("show", "master:" + paths[0]), "published");
    assert.doesNotMatch(remote("show", "master:src/content/blog/demo.md"), /private/);
    assert.match(remote("show", "master:src/content/contributions/projects/example.md"), /Hello/);
    files.set("Blog/demo.md", Buffer.from("---\nstatus: draft\n---\nsecret"));
    assert.match(run(), /No published changes/);
    files.set("Blog/demo.md", Buffer.from("---\nstatus: archived\n---\nsecret"));
    assert.match(run(), /Pushed/);
    assert.doesNotMatch(remote("ls-tree", "-r", "--name-only", "master"), /demo\.md/);
    git("update-ref", "refs/website/last", "HEAD");
    files.set("Blog/demo.md", post);
    assert.throws(run, /Changed on GitHub/);
});

test("bad metadata, missing images and unsafe paths stop the batch", () => {
    for (const [name, note, message] of [
        ["Blog/demo.md", post, /Missing image/],
        ["Food/demo.md", Buffer.from(post.toString().replace("2026-12-01", "2026-02-30")), /pubDate/],
        [section, Buffer.from(project.toString().replace("https://", "//")), /Invalid links/],
        ["Blog/demo.md", Buffer.from(post.toString().replace("private: omit", "tag: bad")), /Invalid tag/],
        ["Achievements/demo.md", project, /Invalid year/],
        ["Blog/..\/demo.md", post, /filename/],
        [section, Buffer.from(project.toString().replace("https://", "javascript:")), /Invalid links/],
        ["Contributions/projects/demo.md", project, /Missing published section/],
        ["Blog/demo.md", Buffer.from(post.toString().replace("2026-12-01", "unknown")), /pubDate/],
    ]) assert.throws(() => changes(new Map([[name, note]]), () => null), message);
});

test("import round-trips Markdown collections without an initial commit", t => {
    const dir = mkdtempSync(join(tmpdir(), "website-import-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const root = join(dir, "Website");
    execFileSync(process.execPath, ["scripts/website/import.mjs", root]);
    const { files } = snapshot(root);
    const edits = changes(files, path => {
        try { return readFileSync(path); } catch { return null; }
    });
    assert.deepEqual([...edits.keys()], []);
});

test("pasted images, Markdown paths and hero images update together, excluding code and draft assets", t => {
    const dir = mkdtempSync(join(tmpdir(), "website-assets-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const root = join(dir, "Website");
    for (const path of ["Website/Blog", "Website/Contributions/projects", "images"])
        mkdirSync(join(dir, path), { recursive: true });
    const asset = join(dir, "images/Pasted image (1).png");
    writeFileSync(asset, "first image");
    writeFileSync(join(dir, "images/private.png"), "private");
    writeFileSync(join(root, "Blog/demo.md"), post.toString()
        .replace("private: omit", 'heroImage: "[[Pasted image (1).png]]"')
        .replace("![[demo.png]]", "![[Pasted image (1).png|Demo]]\n\n`![[private.png]]`"));
    writeFileSync(join(root, section), "---\nstatus: published\ntitle: Projects\n---\n");
    writeFileSync(join(root, "Contributions/projects/demo.md"),
        project + "\n![Demo](../../../images/Pasted%20image%20(1).png)");
    writeFileSync(join(root, "Blog/private.md"), "---\nstatus: draft\n---\n![[private.png]]");
    const first = snapshot(root);
    assert.equal(first.files.has("@images/private.png"), false);
    const output = changes(first.files, () => null);
    const assets = [...output.keys()].filter(p => p.startsWith("src/assets/"));
    assert.equal(assets.length, 1);
    const path = assets[0].slice(4);
    const blog = output.get("src/content/blog/demo.md").toString();
    assert.ok(blog.includes("heroImage: ../../" + path));
    assert.ok(blog.includes("![Demo](../../" + path + ")"));
    assert.ok(output.get("src/content/contributions/projects/demo.md").toString().includes("../../../" + path));
    writeFileSync(asset, "replacement");
    const next = snapshot(root);
    assert.notEqual(next.digest, first.digest);
    const edits = changes(next.files, key => output.get(key));
    assert.equal(edits.size, 3);
    assert.equal(edits.has(assets[0]), false);
});
