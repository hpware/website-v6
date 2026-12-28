const { Plugin, Notice, moment, MarkdownView, parseYaml } = require("obsidian");
const { imageFile, references, resolveImage, split } = require("./images.js");

const dashboard = "Website/Publish.md";
const hash = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))
    .map(byte => byte.toString(16).padStart(2, "0")).join("");

module.exports = class WebsitePublisher extends Plugin {
    onload() {
        const publish = () => this.publish().catch(error => new Notice(error.message));
        this.addRibbonIcon("upload-cloud", "Publish website", publish);
        this.addCommand({ id: "publish", name: "Publish website", callback: publish });
        for (const type of ["blog", "project"]) {
            this.addCommand({
                id: "new-" + type, name: "New " + type + " draft",
                callback: () => this.draft(type).catch(error => new Notice(error.message)),
            });
        }
        this.registerEvent(this.app.vault.on("modify", async file => {
            if (file.path !== dashboard) return;
            const result = (await this.app.vault.read(file)).match(/^Last result: (.+)$/m);
            if (result) new Notice(result[1], 10000);
        }));
    }

    async draft(type) {
        const blog = type === "blog";
        const folder = blog ? "Website/Blog" : "Website/Contributions/projects";
        const fields = blog ? `description: ""\npubDate: ${moment().format("YYYY-MM-DD")}`
            : "categories: []\nlinks: []\nisUnmaintained: false\norder: 0";
        const note = await this.app.vault.create(
            `${folder}/new-${type}-${Date.now()}.md`,
            `---\ntitle: ""\nstatus: draft\n${fields}\n---\n\n`,
        );
        await this.app.workspace.getLeaf().openFile(note);
    }

    async publish() {
        const { vault, workspace } = this.app;
        const file = vault.getFileByPath(dashboard);
        if (!file) throw new Error("Wait for Website/Publish.md to sync.");
        await workspace.getActiveViewOfType(MarkdownView)?.save();
        const files = vault.getFiles();
        const images = new Map(files.filter(file => imageFile.test(file.path)).map(file => [file.path, file]));
        const paths = new Set(images.keys());
        const selected = new Set();
        const lines = [];
        for (const note of files) {
            if (!/^Website\/(Blog\/[^/]+|Contributions\/[^/]+\/[^/]+)\.md$/i.test(note.path)) continue;
            const name = note.path.slice("Website/".length);
            const bytes = await vault.readBinary(note);
            lines.push(name + ":" + await hash(bytes));
            const data = split(new TextDecoder().decode(bytes), parseYaml);
            for (const raw of references(name, data)) {
                const path = resolveImage(raw, name, paths);
                if (!path) throw new Error("Missing image: " + raw);
                selected.add(path);
            }
        }
        for (const path of selected) {
            lines.push("@" + path + ":" + await hash(await vault.readBinary(images.get(path))));
        }
        const digest = await hash(new TextEncoder().encode(lines.sort().join("\n")));
        await vault.process(file, current => {
            if (!current.includes("- [ ] Publish website")) throw new Error("Check Website/Publish.md for the pending request.");
            return "# Website\n\n- [x] Publish website\n\nSnapshot: " + digest + "\n";
        });
        new Notice("Queued for sync. Check Website/Publish.md for the result.");
    }
};
