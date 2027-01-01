// Run with Node after pnpm build. No server or production credentials required.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";
import vercel from "../vercel.json" with { type: "json" };
import output from "../.vercel/output/config.json" with { type: "json" };
import app from "../.vercel/output/functions/_render.func/dist/server/entry.mjs";

const assets = new URL("../.vercel/output/static/", import.meta.url);
const rules = [...vercel.routes, ...output.routes].filter(rule => rule.headers);
function staticHeaders(path) {
    const headers = new Headers();
    for (const { src, headers: values } of rules) {
        if (new RegExp(src).test(path)) {
            for (const [key, value] of Object.entries(values)) headers.append(key, value);
        }
    }
    return headers;
}

function check(path, headers, html) {
    assert.equal(headers.get("X-Frame-Options"), "SAMEORIGIN", path);
    assert.equal(headers.get("Referrer-Policy"), "strict-origin-when-cross-origin", path);
    assert.equal(headers.get("X-Content-Type-Options"), "nosniff", path);
    assert.match(headers.get("Permissions-Policy"), /camera=\(\)/, path);
    const csp = headers.get("Content-Security-Policy");
    assert.match(csp, /frame-ancestors 'self'/, path);
    if (!html) return;

    assert.match(csp, /default-src 'self'/, path);
    assert.doesNotMatch(csp, /default-src 'none'|script-src[^;]*'unsafe-(inline|eval)'/, path);
    assert.match(csp, /img-src [^;]*https:/, path);
    const { document } = parseHTML(html);
    if (document.querySelector('script[src="https://data.yuanhau.com/script.js"]')) {
        assert.match(csp, /script-src [^;]*https:\/\/data\.yuanhau\.com\/script\.js/, path);
        assert.match(csp, /connect-src [^;]*https:\/\/data\.yuanhau\.com [^;]*https:\/\/api\.lanyard\.rest/, path);
    }
    for (const node of document.querySelectorAll('script:not([src]):not([type="application/ld+json"]), style')) {
        const hash = createHash("sha256").update(node.textContent).digest("base64");
        const directive = csp.split(";").find(value => value.trim().startsWith(node.localName + "-src "));
        assert.ok(directive?.includes(`'sha256-${hash}'`), `${path} has an unapproved inline ${node.localName}`);
    }
}

async function request(path, status, accept = "text/html") {
    const response = await app.fetch(new Request("https://example.com" + path, { headers: { accept } }));
    assert.equal(response.status, status, path);
    const body = await response.text();
    const type = response.headers.get("Content-Type");
    if (accept === "text/markdown") assert.match(type, /^text\/markdown/);
    check(path, response.headers, type?.startsWith("text/html") ? body : undefined);
}

const posts = new Set();
for (const file of readdirSync(assets, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const path = "/" + relative(fileURLToPath(assets), join(file.parentPath, file.name));
    if (!path.endsWith("/index.html")) {
        check(path, staticHeaders(path));
        continue;
    }
    const html = readFileSync(new URL("." + path, assets), "utf8");
    const directory = path.slice(0, -"/index.html".length);
    for (const url of [directory, directory + "/", path]) check(url, staticHeaders(url), html);
    if (directory.endsWith("/blog")) {
        for (const [, post] of html.matchAll(/href="(\/(?:en|zh-TW)\/blog\/[^/"]+\/)"/g)) posts.add(post);
    }
}
assert.ok(posts.size);
for (const post of posts) await request(post, 200);
await request([...posts][0], 200, "text/markdown");
await request("/", 307);
await request("/en/404", 404);
await request("/system-admin", 302);
await request("/system-admin/login", 200);
await request("/system-admin/api/uploads", 401);
console.log(`Security headers passed for static files, ${posts.size} posts, redirects, admin and error responses.`);
