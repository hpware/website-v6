// @ts-check

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import mdx from "@astrojs/mdx";
import { unified } from "@astrojs/markdown-remark";
import vercel from "@astrojs/vercel";
import { defineConfig, envField, memoryCache } from "astro/config";

import tailwindcss from "@tailwindcss/vite";

import react from "@astrojs/react";
import { PHOTO_HOSTS } from "./src/lib/photoHosts";
import { prerenderedMarkdown } from "./src/lib/prerenderedMarkdown";
import { rehypeImageAttributes } from "./src/lib/rehypeImageAttributes";

function optionalServerSecret() {
  return envField.string({ context: "server", access: "secret", optional: true });
}

export default defineConfig({
  site: "https://yuanhau.com",
  output: "server",
  adapter: vercel({ staticHeaders: true }),
  cache: { provider: memoryCache({ max: 32 }) },
  routeRules: {
    "/en/learning": { maxAge: 3600 },
    "/zh-TW/learning": { maxAge: 3600 },
  },
  build: { inlineStylesheets: "never" },
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "form-action 'self'",
        "frame-ancestors 'self'",
        "img-src 'self' https: data:",
      ],
      scriptDirective: {
        resources: ["'self'", "https://data.yuanhau.com/script.js"],
        // These run before paint. Hash the same raw files the components inline.
        hashes: ["initialPage.js", "filterList.js"].map((name) => {
          const script = readFileSync(new URL(`./src/components/${name}`, import.meta.url));
          return /** @type {const} */ (`sha256-${createHash("sha256").update(script).digest("base64")}`);
        }),
      },
      // Shiki and dynamic layout values use style attributes.
      styleDirective: {
        resources: [{ kind: "attribute", resource: "'unsafe-inline'" }],
      },
    },
  },
  integrations: [
    mdx(), react(), prerenderedMarkdown(),
    {
      name: "static-csp-paths",
      hooks: {
        // Vercel treats these keys as regexes. A page and its directory URL
        // must get the same hashes without matching child pages.
        "astro:build:generated"({ routeToHeaders }) {
          for (const [path, entry] of [...routeToHeaders]) {
            if (entry.route.type !== "page") continue;
            routeToHeaders.delete(path);
            const escaped = path.replace(/\/$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            routeToHeaders.set(`^${escaped}(?:/index\\.html|/)?$`, entry);
          }
        },
      },
    },
  ],
  // src/lib/pagePrefetch.ts does this instead.
  prefetch: false,
  // Admin panel secrets (read at runtime on the server, never sent to the browser).
  env: {
    schema: {
      // Hex SHA-512 of the admin password: `printf %s 'password' | shasum -a 512`
      ADMIN_PASSWORD_SHA512: optionalServerSecret(),
      // Random string used to sign the admin session cookie.
      ADMIN_SESSION_SECRET: optionalServerSecret(),
      // Shared with Convex (`npx convex env set ADMIN_API_SECRET ...`) for admin-only functions.
      ADMIN_API_SECRET: optionalServerSecret(),
      // Bearer token for POST /api/nameservers/sync, for the service that sends in DNS server
      // stats. Any long random string.
      NAMESERVER_SYNC_TOKEN: optionalServerSecret(),
      // S3-compatible storage (Cloudflare R2, MinIO, ...) for admin uploads. Browsers upload
      // straight to it with presigned URLs, so the bucket needs CORS for PUT from this site.
      // R2: https://<account id>.r2.cloudflarestorage.com with S3_REGION=auto
      S3_ENDPOINT: optionalServerSecret(),
      S3_REGION: envField.string({
        context: "server",
        access: "secret",
        default: "us-east-1",
      }),
      S3_BUCKET: optionalServerSecret(),
      S3_ACCESS_KEY_ID: optionalServerSecret(),
      S3_SECRET_ACCESS_KEY: optionalServerSecret(),
      // Public base URL objects are served from (R2: the bucket's custom domain or r2.dev URL)
      S3_PUBLIC_URL: optionalServerSecret(),
    },
  },
  image: {
    domains: PHOTO_HOSTS,
  },
  markdown: {
    processor: unified({ rehypePlugins: [rehypeImageAttributes] }),
  },

  vite: {
    plugins: [tailwindcss()],
    // Avoid the client router's data: script for synchronizing inline modules.
    build: { assetsInlineLimit: (path) => path.endsWith(".js") ? false : undefined },
  },
});
