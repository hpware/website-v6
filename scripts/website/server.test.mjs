import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { credentials } from "./auth.ts";
import { snapshot } from "./content.mjs";
import { handler } from "./server.ts";

test("the publisher requires login and a matching snapshot before pushing to its configured remote", async t => {
    const dir = mkdtempSync(join(tmpdir(), "publisher-server-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: "pipe" }).trim();
    git("init", "--bare", "remote.git");
    git("init", "-b", "master");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    git("remote", "add", "origin", "./remote.git");
    const projects = "src/content/contributions/projects";
    mkdirSync(join(dir, projects), { recursive: true });
    writeFileSync(join(dir, projects, "section.md"), "---\ntitle: Projects\nstatus: published\n---\n");
    git("add", "src");
    git("commit", "-m", "Setup");
    git("push", "origin", "master");
    git("update-ref", "refs/website/last", "HEAD");
    const root = join(dir, "vault/Website");
    mkdirSync(join(root, "Blog"), { recursive: true });
    mkdirSync(join(root, "Contributions"));
    const note = join(root, "Blog/test.md");
    writeFileSync(note, "---\ntitle: Demo\ndescription: Example\npubDate: 2026-12-01\nstatus: published\n---\nDemo");
    mkdirSync(join(root, "Achievements"));
    const achievement = join(root, "Achievements/first.md");
    const fields = "---\ntitle: First place\nyear: 2026\nicon: trophy\nstatus: ";
    writeFileSync(achievement, fields + "draft\n---\nPrivate");
    const stale = snapshot(root).digest;
    writeFileSync(achievement, fields + "published\n---\n![[award.png]]");
    writeFileSync(join(root, "award.png"), "certificate");
    const digest = snapshot(root).digest;

    const login = { username: "author", password: "test-only-password" };
    const server = createServer(handler(await credentials(login.username, login.password), root, dir));
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());
    const post = (route, data, token) => fetch("http://127.0.0.1:" + server.address().port + route, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
        body: JSON.stringify(data),
    });
    assert.equal((await post("/publish", { digest })).status, 401);
    assert.equal((await post("/publish", { digest }, "invalid")).status, 401);
    assert.equal((await post("/login", { ...login, password: "incorrect" })).status, 401);
    const response = await post("/login", login);
    assert.equal(response.status, 200);
    const { token } = await response.json();
    assert.equal((await post("/publish", { digest, branch: "other" }, token)).status, 400);
    assert.equal((await post("/publish", { digest: stale }, token)).status, 409);
    assert.equal(git("--git-dir=remote.git", "rev-parse", "master"), git("rev-parse", "HEAD"));
    const pushed = await post("/publish", { digest }, token);
    assert.equal(pushed.status, 200);
    assert.match((await pushed.json()).message, /Pushed/);
    assert.match(git("--git-dir=remote.git", "show", "master:src/content/blog/test.md"), /Demo/);
    const remoteNote = "master:src/content/achievements/first.md";
    const published = git("--git-dir=remote.git", "show", remoteNote);
    assert.match(published, /First place/);
    assert.match(published, /\.\.\/\.\.\/assets\/website\/[a-f0-9]{64}\.png/);
    assert.equal((await (await post("/publish", { digest }, token)).json()).message, "No published changes.");

    const publishLatest = () => post("/publish", { digest: snapshot(root).digest }, token);
    writeFileSync(achievement, fields + "draft\n---\nPrivate");
    assert.equal((await publishLatest()).status, 200);
    assert.equal(git("--git-dir=remote.git", "show", remoteNote), published);
    writeFileSync(achievement, fields + "archived\n---\nPrivate");
    assert.equal((await publishLatest()).status, 200);
    assert.doesNotMatch(git("--git-dir=remote.git", "ls-tree", "-r", "--name-only", "master"), /achievements/);
});
