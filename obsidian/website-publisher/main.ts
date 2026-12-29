import { App, MarkdownView, Notice, Plugin, SuggestModal, TFolder, parseYaml, type TAbstractFile } from "obsidian";
import { draft, folderOf, kindOf } from "./collections";
import { search, WebsiteIndex, type Result } from "./index";
import { login, push } from "./login";

function report(error: unknown) {
    new Notice(error instanceof Error ? error.message : String(error), 10000);
}

class Picker extends SuggestModal<string> {
    choose: (value: string) => void;
    options: string[];

    constructor(app: App, prompt: string, options: string[], choose: (value: string) => void) {
        super(app);
        this.setPlaceholder(prompt);
        this.options = options;
        this.choose = choose;
    }

    getSuggestions(query: string) { return this.options.filter(value => value.includes(query.toLowerCase())); }
    renderSuggestion(value: string, el: HTMLElement) { el.setText(value); }
    onChooseSuggestion(value: string) { this.choose(value); }
}

class WebsiteSearch extends SuggestModal<Result> {
    private index: WebsiteIndex;

    constructor(app: App, index: WebsiteIndex) {
        super(app);
        this.index = index;
        this.limit = 60;
        this.setPlaceholder("Search Website…  type:food  status:draft  is:active");
        this.setInstructions([{ command: "Enter", purpose: "Open note" }, { command: "Esc", purpose: "Close" }]);
    }

    async getSuggestions(query: string) {
        try { return search(await this.index.entries(), query).slice(0, this.limit); }
        catch (error) { report(error); return []; }
    }

    renderSuggestion(note: Result, el: HTMLElement) {
        el.createDiv({ text: note.title });
        el.createEl("small", { cls: "mod-muted", text: [note.status, note.name, note.error].filter(Boolean).join(" · ") });
    }

    onChooseSuggestion(note: Result) {
        const file = this.app.vault.getFileByPath("Website/" + note.name);
        if (!file) return void new Notice("Note moved or deleted. Search again.");
        void this.app.workspace.getLeaf().openFile(file).catch(report);
    }
}

export default class WebsitePublisher extends Plugin {
    private token?: string;
    private publishing = false;
    private index!: WebsiteIndex;

    onload() {
        const { vault, workspace } = this.app;
        this.index = new WebsiteIndex(vault, parseYaml);
        const invalidate = (file: TAbstractFile) => this.index.invalidate(file.path, file instanceof TFolder);
        this.registerEvent(vault.on("modify", invalidate));
        this.registerEvent(vault.on("create", invalidate));
        this.registerEvent(vault.on("delete", invalidate));
        this.registerEvent(vault.on("rename", (file, old) => {
            this.index.invalidate(old, file instanceof TFolder);
            invalidate(file);
        }));

        const publish = () => this.publish().catch(report);
        const find = () => this.find().catch(report);
        this.addRibbonIcon("upload-cloud", "Publish website", publish);
        this.addRibbonIcon("search", "Search website notes", find);
        this.addCommand({ id: "search", name: "Search website notes", callback: find });
        this.addCommand({ id: "publish", name: "Publish website", callback: publish });
        this.addCommand({ id: "check", name: "Check website notes", callback: async () => {
            try {
                await workspace.getActiveViewOfType(MarkdownView)?.save();
                await this.index.snapshot();
                new Notice("Local website notes and images passed. Nothing was published.");
            } catch (error) { report(error); }
        } });
        this.addCommand({ id: "working", name: "Toggle working on", checkCallback: checking => {
            const file = workspace.getActiveFile();
            if (!file?.path.startsWith("Website/") ||
                !["project", "contribution"].includes(kindOf(file.path.slice(8)))) return false;
            if (!checking) void this.app.fileManager.processFrontMatter(file, (fields: Record<string, unknown>) => {
                const categories = fields.categories ?? [];
                if (!Array.isArray(categories) || categories.some(value => typeof value !== "string"))
                    throw new Error("Set categories to a list of text values first.");
                const others = categories.filter(value => value.toLowerCase() !== "working on");
                const enable = categories.length === others.length || fields.isUnmaintained === true;
                if (enable) fields.isUnmaintained = false;
                fields.categories = enable ? [...others, "Working on"] : others;
            }).then(() => new Notice("Categories saved. Run Publish website to apply changes.")).catch(report);
            return true;
        } });
        this.addCommand({ id: "logout", name: "Forget session", callback: () => {
            this.token = undefined;
            new Notice("Publisher session cleared.");
        } });
        this.addCommand({ id: "status", name: "Change publishing status", checkCallback: checking => {
            const file = workspace.getActiveFile();
            if (!file?.path.startsWith("Website/") || !folderOf(file.path.slice(8))) return false;
            if (!checking) new Picker(this.app, "Change status of " + file.basename, ["draft", "published", "archived"], status => {
                void this.app.fileManager.processFrontMatter(file, (fields: Record<string, unknown>) => {
                    fields.status = status;
                }).then(() => new Notice("Status saved. Run Publish website to apply changes.")).catch(report);
            }).open();
            return true;
        } });
        for (const type of ["blog", "food", "project", "achievement", "contribution"] as const) {
            this.addCommand({
                id: "new-" + type, name: "New " + type + " draft",
                callback: () => {
                    if (type !== "contribution") return this.createDraft(type).catch(report);
                    const groups = vault.getMarkdownFiles().flatMap(file => {
                        const match = /^Website\/Contributions\/([a-z0-9_-]+)\/section\.md$/.exec(file.path);
                        return match ? [match[1]] : [];
                    });
                    if (!groups.length) return void new Notice("Create Contributions/<group>/section.md first.");
                    new Picker(this.app, "Contribution section", groups.sort(), group =>
                        void this.createDraft(type, group).catch(report)).open();
                },
            });
        }
    }

    private async createDraft(type: Parameters<typeof draft>[0], group?: string) {
        const { vault, workspace } = this.app;
        const { folder, fields } = draft(type, group);
        const path = "Website/" + folder;
        if (!vault.getAbstractFileByPath(path)) await vault.createFolder(path);
        const note = await vault.create(
            `${path}/new-${type}-${Date.now()}.md`,
            `---\ntitle: ""\nstatus: draft\n${fields}\n---\n\n`,
        );
        await workspace.getLeaf().openFile(note);
    }

    private async find() {
        await this.app.workspace.getActiveViewOfType(MarkdownView)?.save();
        new WebsiteSearch(this.app, this.index).open();
    }

    private async publish() {
        if (this.publishing) return;
        this.publishing = true;
        try {
            this.token ??= await login(this.app);
            if (!this.token) return;
            await this.app.workspace.getActiveViewOfType(MarkdownView)?.save();
            new Notice("Checking synced notes and images…");
            const digest = await this.index.snapshot();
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
}
