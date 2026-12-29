import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { build } from "esbuild";
import { parse, stringify } from "yaml";

// Exercise the actual browser bundle against the Obsidian APIs the plugin uses.
test("plugin commands work together, including stale results, duplicate clicks and expired sessions", async () => {
    const { outputFiles } = await build({
        entryPoints: ["obsidian/website-publisher/main.ts"], platform: "browser", format: "cjs",
        bundle: true, minify: true, external: ["obsidian"], write: false,
    });
    const commands = {}, events = {}, icons = {}, notices = [], requests = [];
    const files = new Map();
    let current, modal, saved = 0;
    const retry = Promise.withResolvers();
    const vault = {
        on(name, fn) { events[name] = fn; },
        async create(path, text) {
            const file = { path, text, stat: { mtime: 1, size: text.length } };
            files.set(path, file);
            events.create(file);
            return file;
        },
        getFileByPath: path => files.get(path),
        getAbstractFileByPath: () => true,
        getFiles: () => [...files.values()],
        getMarkdownFiles: () => [...files.values()],
        readBinary: async file => new TextEncoder().encode(file.text).buffer,
    };
    const app = {
        vault,
        workspace: {
            getActiveFile: () => current,
            getActiveViewOfType: () => ({ async save() { saved++; } }),
            getLeaf: () => ({ async openFile(file) { current = file; } }),
        },
        fileManager: {
            async processFrontMatter(file, update) {
                const [, yaml, body] = file.text.split("---");
                const data = parse(yaml);
                update(data);
                file.text = "---\n" + stringify(data) + "---" + body;
                events.modify(file);
            },
        },
    };
    class Modal {
        constructor(app) { this.app = app; }
        setPlaceholder() {}
        setInstructions() {}
        open() {
            modal = this;
            if (requests.length === 1) retry.resolve();
        }
    }
    const obsidian = {
        Plugin: class {
            app = app;
            addCommand(cmd) { commands[cmd.id] = cmd; }
            addRibbonIcon(icon, name, fn) { assert.ok(name); icons[icon] = fn; }
            registerEvent() {}
        },
        Modal, SuggestModal: Modal, TFolder: class {}, parseYaml: parse,
        Notice: class { constructor(text) { notices.push(text); } },
        requestUrl: async req => {
            requests.push(req);
            if (req.headers.Authorization === "Bearer expired") return { status: 401 };
            return { status: 200, json: { message: "Published" } };
        },
    };
    const module = {};
    new Function("require", "module", outputFiles[0].text)(name => {
        assert.equal(name, "obsidian");
        return obsidian;
    }, module);
    const plugin = new module.exports.default();
    plugin.onload();
    await commands["new-food"].callback();
    assert.match(current.path, /^Website\/Food\/new-food-/);
    assert.match(current.text, /rating: 0/);
    commands.status.checkCallback(false);
    modal.onChooseSuggestion("published");
    await commands.check.callback();
    assert.match(notices.at(-1), /Invalid title/);
    modal.onChooseSuggestion("draft");
    await vault.create("Website/Contributions/oss/section.md", "---\ntitle: OSS\nstatus: published\n---\n");
    commands["new-contribution"].callback();
    assert.deepEqual(modal.getSuggestions("OSS"), ["oss"]);
    modal.onChooseSuggestion("oss");
    await setImmediate();
    assert.match(current.path, /Contributions\/oss\/new-contribution/);
    current.text = current.text.replace("categories: []", "categories: [Other]").replace("isUnmaintained: false", "isUnmaintained: true");
    commands.working.checkCallback(false);
    assert.match(current.text, /isUnmaintained: false/);
    await icons.search();
    const [hit] = await modal.getSuggestions("is:active");
    assert.equal(hit.name, current.path.slice(8));
    commands.working.checkCallback(false);
    assert.match(current.text, /Other/);
    assert.deepEqual(await modal.getSuggestions("is:active"), []);
    files.delete(current.path);
    events.delete(current);
    modal.onChooseSuggestion(hit);
    assert.match(notices.at(-1), /deleted/);
    await commands.check.callback();
    assert.equal(requests.length, 0);
    const publish = icons["upload-cloud"]();
    await commands.publish.callback();
    modal.finish("expired");
    await retry.promise;
    assert.equal(requests.length, 1);
    modal.finish("valid");
    await publish;
    assert.equal(requests.length, 2);
    assert.equal(requests[0].body, requests[1].body);
    assert.deepEqual(Object.keys(JSON.parse(requests[0].body)), ["digest"]);
    assert.equal(notices.at(-1), "Published");
    assert.ok(saved >= 3);
    commands.logout.callback();
    const cancelled = commands.publish.callback();
    modal.finish();
    await cancelled;
    assert.equal(requests.length, 2);
});
