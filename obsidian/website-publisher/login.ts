import { App, Modal, requestUrl } from "obsidian";

const server = "https://website-publisher.rt1vps.ai.yhw.tw";

async function post(path: string, data: object, token?: string) {
    const response = await requestUrl({
        url: server + path,
        method: "POST",
        headers: token ? { Authorization: "Bearer " + token } : {},
        contentType: "application/json",
        body: JSON.stringify(data),
        throw: false,
    });
    if (response.status >= 500) throw new Error("Publisher unavailable. Check the server log.");
    return response;
}

class LoginModal extends Modal {
    private finish: (token?: string) => void;

    constructor(app: App, finish: (token?: string) => void) {
        super(app);
        this.finish = finish;
    }

    onOpen() {
        this.setTitle("Sign in to Website Publisher");
        this.contentEl.createEl("p", { text: new URL(server).hostname });
        const form = this.contentEl.createEl("form");
        const username = form.createEl("input", {
            attr: { placeholder: "Username", "aria-label": "Username", autocomplete: "username", required: "" },
        });
        const password = form.createEl("input", {
            type: "password",
            attr: { placeholder: "Password", "aria-label": "Password", autocomplete: "current-password", required: "" },
        });
        const status = form.createEl("p", { attr: { role: "alert" } });
        const submit = form.createEl("button", { type: "submit", cls: "mod-cta", text: "Sign in and publish" });
        form.onsubmit = async event => {
            event.preventDefault();
            if (submit.disabled) return;
            submit.disabled = true;
            try {
                const response = await post("/login", { username: username.value, password: password.value });
                if (response.status !== 200) {
                    status.setText(response.status === 429 ? "Too many attempts. Try again in a minute." : "Sign-in failed.");
                    return;
                }
                const token: unknown = response.json.token;
                if (typeof token !== "string") throw new Error("Invalid publisher response.");
                this.finish(token);
                this.close();
            } catch {
                status.setText("Could not connect to the publisher.");
            } finally {
                password.value = "";
                submit.disabled = false;
            }
        };
        username.focus();
    }

    onClose() {
        this.contentEl.empty();
        this.finish();
    }
}

export function login(app: App) {
    return new Promise<string | undefined>(resolve => new LoginModal(app, resolve).open());
}

export async function push(token: string, digest: string) {
    for (let attempt = 0; attempt < 15; attempt++) {
        const response = await post("/publish", { digest }, token);
        if (response.status === 401) return;
        if (response.status !== 409) {
            const message: unknown = response.json.message;
            if (typeof message !== "string") throw new Error("Unexpected response from the publisher.");
            return message;
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
    return "Files still syncing or changed. Try again when Obsidian Sync finishes.";
}
