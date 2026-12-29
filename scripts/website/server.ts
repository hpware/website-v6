import { readFileSync } from "node:fs";
import type { RequestListener } from "node:http";
import { createServer } from "node:https";
import { join } from "node:path";
import { z } from "zod";
import { Sessions, type Credentials } from "./auth.ts";
import { snapshot } from "./content.mjs";
import { publish } from "./publish.mjs";

const login = z.object({ username: z.string().min(1), password: z.string().max(512) }).strict();
const request = z.object({ digest: z.string().regex(/^[a-f0-9]{64}$/) }).strict();

export function handler(account: Credentials, root: string, repo: string): RequestListener {
    const sessions = new Sessions(account);
    return async (req, res) => {
        function send(status: number, data: object = {}) {
            res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
            res.end(JSON.stringify(data));
        }
        if (req.method !== "POST" || !["/login", "/publish"].includes(req.url ?? "")) return send(404);
        if (req.url === "/publish" && !sessions.valid(req.headers.authorization)) return send(401);
        if (req.headers["content-type"]?.split(";")[0] !== "application/json") return send(415);
        let body: unknown;
        try {
            let text = "";
            req.setEncoding("utf8");
            for await (const chunk of req) {
                text += chunk;
                if (text.length > 4096) return send(413);
            }
            body = JSON.parse(text);
        } catch {
            return send(400);
        }

        try {
            if (req.url === "/login") {
                const result = login.safeParse(body);
                if (!result.success) return send(400);
                const { status, token } = await sessions.login(result.data.username, result.data.password);
                return send(status, { token });
            }
            const result = request.safeParse(body);
            if (!result.success) return send(400);
            const { digest } = result.data;
            const current = snapshot(root);
            if (current.digest !== digest) return send(409);
            // Git operations run serially. Recheck the exact requested snapshot before pushing.
            const message = publish(current.files, repo, () => {
                if (snapshot(root).digest !== digest) throw new Error("Notes changed during publication. Publish again.");
            });
            return send(200, { message });
        } catch (error) {
            if (error instanceof Error && !("code" in error) && !("status" in error)) {
                return send(422, { message: error.message.split("\n")[0].slice(0, 240) });
            }
            console.error("Publisher operation failed", error instanceof Error ? error.name : "Unknown error");
            return send(500);
        }
    };
}

if (import.meta.main) {
    const [root, config, host] = process.argv.slice(2);
    const read = (file: string) => readFileSync(join(config, file), "utf8");
    const account = JSON.parse(read("credentials.json"));
    createServer({
        key: read("key.pem"),
        cert: read("cert.pem"),
        requestTimeout: 15_000,
        headersTimeout: 10_000,
    }, handler(account, root, process.cwd())).listen(41846, host);
}
