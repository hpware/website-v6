import { Plugin, Notice, MarkdownView, parseYaml, type TFile } from "obsidian";
import { imageFile, references, resolveImage, split } from "./images";
import { login, push } from "./login";

const draftFolders = {
    blog: "Website/Blog",
    project: "Website/Contributions/projects",
    achievement: "Website/Achievements",
};

const hash = async (bytes: BufferSource) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))
    .map(byte => byte.toString(16).padStart(2, "0")).join("");

export default class WebsitePublisher extends Plugin {
    private token?: string;
    private publishing = false;

    onload() {
        const publish = () => this.publish().catch(error => new Notice(error.message));
        this.addRibbonIcon("upload-cloud", "Publish website", publish);
        this.addCommand({ id: "publish", name: "Publish website", callback: publish });
        this.addCommand({ id: "logout", name: "Forget session", callback: () => {
            this.token = undefined;
            new Notice("Publisher session cleared.");
        } });
        for (const type of ["blog", "project", "achievement"] as const) {
            this.addCommand({
                id: "new-" + type, name: "New " + type + " draft",
                callback: () => this.draft(type).catch(error => new Notice(error.message)),
            });
        }
    }

    private async draft(type: keyof typeof draftFolders) {
        const folder = draftFolders[type];
        const today = new Date();
        const year = today.getFullYear();
        today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
        const fields = {
            blog: `description: ""\npubDate: ${today.toISOString().slice(0, 10)}`,
            project: "categories: []\nlinks: []\nisUnmaintained: false\norder: 0",
            achievement: `year: ${year}\nicon: award\norder: 0`,
        }[type];
        const note = await this.app.vault.create(
            `${folder}/new-${type}-${Date.now()}.md`,
            `---\ntitle: ""\nstatus: draft\n${fields}\n---\n\n`,
        );
        await this.app.workspace.getLeaf().openFile(note);
    }

    private async publish() {
        if (this.publishing) return;
        this.publishing = true;
        try {
            this.token ??= await login(this.app);
            if (!this.token) return;
            const digest = await this.snapshot();
            new Notice("Checking synced notes and images…");
            let result = await push(this.token, digest);
            if (!result) {
                this.token = await login(this.app);
                if (!this.token) return;
                result = await push(this.token, digest);
            }
            new Notice(result ?? "Session expired. Sign in again.", 10000);
        } finally {
            this.publishing = false;
        }
    }

    private async snapshot() {
        const { vault, workspace } = this.app;
        await workspace.getActiveViewOfType(MarkdownView)?.save();
        const files = vault.getFiles();
        const images = new Map(files.filter(file => imageFile.test(file.path)).map(file => [file.path, file]));
        const paths = new Set(images.keys());
        const selected = new Set<TFile>();
        const lines: string[] = [];
        for (const note of files) {
            if (!/^Website\/((?:Blog|Achievements)\/[^/]+|Contributions\/[^/]+\/[^/]+)\.md$/i.test(note.path)) continue;
            const name = note.path.slice("Website/".length);
            const bytes = await vault.readBinary(note);
            lines.push(name + ":" + await hash(bytes));
            const data = split(new TextDecoder().decode(bytes), parseYaml);
            for (const raw of references(name, data)) {
                const path = resolveImage(raw, name, paths);
                const image = path && images.get(path);
                if (!image) throw new Error("Missing image: " + raw);
                selected.add(image);
            }
        }
        for (const image of selected) {
            lines.push("@" + image.path + ":" + await hash(await vault.readBinary(image)));
        }
        return hash(new TextEncoder().encode(lines.sort().join("\n")));
    }
}
