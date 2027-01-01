import { test, expect } from "bun:test";
import { configureAuth } from "../src/lib/configureCommentAuth.ts";

const origin = "https://example.test";
const settings = {
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
};
const commentAuth = configureAuth(key => settings[key]);
const cookie = response => response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");

test("GitHub sign-in retains the numeric account ID in a stateless session", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async input => {
        const url = String(input);
        if (url.endsWith("/access_token")) return Response.json({ access_token: "test", token_type: "bearer" });
        if (url.endsWith("/user")) return Response.json({ id: 42, login: "reader", name: "Private Name", email: "reader@example.test" });
        if (url.endsWith("/user/emails")) return Response.json([{ email: "reader@example.test", verified: true }]);
        throw new Error("Unexpected request");
    };
    try {
        const start = await commentAuth.handler(new Request(origin + "/api/auth/sign-in/social", {
            method: "POST", headers: { "Content-Type": "application/json", origin },
            body: JSON.stringify({ provider: "github", callbackURL: "/en/blog/first/#comments" }),
        }));
        expect(start.status).toBe(200);
        const state = new URL((await start.json()).url).searchParams.get("state");
        const end = await commentAuth.handler(new Request(origin + "/api/auth/callback/github?code=test&state=" + encodeURIComponent(state), {
            headers: { cookie: cookie(start) },
        }));
        expect(end.headers.get("location")).toContain("/en/blog/first/#comments");
        const session = await commentAuth.api.getSession({ headers: new Headers({ cookie: cookie(end) }) });
        expect(session.user.githubId).toBe("42");
        expect(session.user.name).toBe("reader");
    } finally {
        globalThis.fetch = original;
    }
});
