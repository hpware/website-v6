import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "yaml";
import { WebsiteIndex, search } from "../../obsidian/website-publisher/index.ts";
import { references, resolveImage } from "../../obsidian/website-publisher/images.ts";
import { draft } from "../../obsidian/website-publisher/collections.ts";

function fixture() {
    const files = new Map();
    let reads = 0;
    const vault = {
        getMarkdownFiles: () => vault.getFiles().filter(file => file.path.endsWith(".md")),
        getFiles: () => [...files.values()],
        readBinary: async file => {
            reads++;
            return new TextEncoder().encode(file.raw).buffer;
        },
    };
    const index = new WebsiteIndex(vault, parse);
    const put = (path, raw) => {
        const file = files.get(path) ?? { path, stat: { mtime: 1 } };
        file.raw = raw;
        file.stat.size = raw.length;
        files.set(path, file);
        index.invalidate(path);
        return file;
    };
    return { vault, files, index, put, reads: () => reads };
}

const post = "---\ntitle: Café ＡＢＣ\ndescription: Lunch\npubDate: 2026-12-01\nstatus: published\n";
const food = post + "location: 台北\nrating: 0\n---\n勝田 日式豬排 [.*]";
const card = "---\ntitle: Test\nstatus: published\ncategories: [Working on]\n---\n";

test("search spans Website only, combining paths, properties, Unicode and literal phrases", async () => {
    const { index, put } = fixture();
    put("Private/password.md", "private");
    put("Website/Food/demo.md", food);
    put("Website/Blog/demo.md", "draft text");
    put("Website/Future Folder/demo.md", food);
    put("Website/Contributions/projects/demo.md", card);
    put("Website/Contributions/projects/section.md", card);
    put("Website/Contributions/oss/section.md", card);
    put("Website/Contributions/oss/demo.md", card.replace("categories:", "isUnmaintained: true\ncategories:"));
    const notes = await index.entries();
    const find = query => search(notes, query).map(item => item.name);
    assert.equal(notes.length, 7);
    assert.deepEqual(find('type:food "勝田 日式" cafe\u0301 abc 台北 [.*] rating:'), ["Food/demo.md"]);
    assert.deepEqual(find('path:"future folder" status:local'), ["Future Folder/demo.md"]);
    assert.deepEqual(find("status:draft type:blog"), ["Blog/demo.md"]);
    assert.deepEqual(find("is:active"), ["Contributions/projects/demo.md"]);
    assert.deepEqual(find("type:contribution"), ["Contributions/oss/demo.md"]);
    assert.deepEqual(find("private"), []);
    await index.snapshot();
});

test("1,500 notes share a scan and repeated queries, edits and moves reread only changed notes", async () => {
    const { index, put, reads, files } = fixture();
    for (let i = 0; i < 1500; i++) put("Website/Blog/" + i + ".md", "text " + i);
    const [a, b] = await Promise.all([index.entries(), index.entries()]);
    assert.equal(a, b);
    for (let i = 0; i < 50; i++) assert.ok(search(await index.entries(), "text " + i).length);
    await index.snapshot();
    assert.equal(reads(), 1500);
    const old = "Website/Blog/1.md";
    const file = put(old, "edit 1");
    assert.equal(search(await index.entries(), "edit").length, 1);
    assert.equal(reads(), 1501);
    files.delete(old);
    file.path = "Website/Blog/moved.md";
    files.set(file.path, file);
    index.invalidate(old);
    index.invalidate(file.path);
    assert.equal(search(await index.entries(), "edit")[0].name, "Blog/moved.md");
    files.delete(file.path);
    index.invalidate(file.path);
    assert.equal(search(await index.entries(), "edit").length, 0);
    assert.equal(reads(), 1502);
    files.clear();
    index.invalidate("Website/Blog", true);
    assert.equal((await index.entries()).length, 0);
});

test("in-flight searches recover from concurrent edits and read errors, in-flight publication stops", async () => {
    const { index, vault, put } = fixture();
    const path = "Website/Food/lunch.md";
    put(path, food);
    const read = vault.readBinary;
    vault.readBinary = async () => { throw new Error("offline"); };
    await assert.rejects(index.entries(), /offline/);
    vault.readBinary = read;
    const query = index.entries();
    put(path, "editing");
    assert.equal((await query)[0].status, "draft");
    const digest = index.snapshot();
    put(path, food);
    await assert.rejects(digest, /Files changed/);
    await index.snapshot();
});

test("BOM, Windows line endings, repeated image references and same-size replacements", async () => {
    const { index, put, reads } = fixture();
    put("Website/Food/lunch.md", "\uFEFF" + (post + 'heroImage: "[[photo 1.png]]"\n---\n![[photo 1.png]]\n![x](photo%201.png)').replaceAll("\n", "\r\n"));
    put("Website/Blog/draft.md", "![[missing.png]]");
    put("Website/Other/local.md", food + "![[never.png]]");
    await assert.rejects(index.snapshot(), /missing image/);
    put("Camera/photo 1.png", "aaaa");
    const before = await index.snapshot();
    assert.equal(await index.snapshot(), before);
    assert.equal(reads(), 3);
    put("Camera/photo 1.png", "bbbb");
    assert.notEqual(await index.snapshot(), before);
    assert.equal(reads(), 4);
    put("Other/photo 1.png", "cccc");
    await assert.rejects(index.snapshot(), /full vault path/);
});

test("invalid metadata, missing sections and duplicate public URLs fail local checks", async () => {
    for (const [path, raw, error] of [
        ["Food/x.md", post, /Unclosed YAML/],
        ["Food/x.md", food.replace("rating: 0", "rating: 5.1"), /rating/],
        ["Blog/x.md", food.replace("2026-12-01", "2026-02-29"), /pubDate/],
        ["Blog/x.md", food.replace("published", "publish"), /status/],
        ["Food/Bad name.md", food, /lowercase/],
        ["Achievements/x.md", card, /year/],
        ["Contributions/projects/demo.md", card, /section.md/],
    ]) {
        const { put, index } = fixture();
        put("Website/" + path, raw);
        await assert.rejects(index.snapshot(), error);
    }
    const { put, index } = fixture();
    put("Website/Blog/demo.md", food);
    put("Website/Food/demo.md", food);
    await assert.rejects(index.snapshot(), /share a URL/);
    put("Website/Blog/demo.md", food.replace("published", "archived"));
    await index.snapshot();
    assert.throws(() => draft("contribution", "../Blog"), /section/);
    assert.equal(draft("contribution", "oss").folder, "Contributions/oss");
});

test("code samples stay literal, percent filenames resolve and folder traversal stops at the vault", () => {
    const body = [
        "   ````md", "![[private.png]]", "```", "![[private.png]]", "````",
        "![meal](<100% lunch.png>)", "`![[private.png]]`", "~~~", "![[private.png]]",
    ].join("\n");
    const paths = references("Food/lunch.md", { fields: { status: "published" }, body });
    assert.deepEqual(paths, ["100% lunch.png"]);
    assert.equal(resolveImage(paths[0], "Food/lunch.md", new Set(["Photos/100% lunch.png"])), "Photos/100% lunch.png");
    assert.throws(() => resolveImage("../../../photo.jpg", "Food/lunch.md", new Set()), /outside vault/);
});
