import type { APIRoute } from "astro";

export const prerender = true;

export const GET: APIRoute = ({ site }) =>
  new Response(`# Content Signals & Allowlists
User-agent: *
Content-Signal: ai-train=no, search=yes, ai-input=no
Disallow: /system-admin/
Disallow: /en/photos/
Disallow: /zh-TW/photos/
Disallow: /en/search/
Disallow: /zh-TW/search/

# ByteSpams
User-agent: Bytespider
Disallow: /
# Spamthropic
User-agent: ClaudeBot
Disallow: /
User-agent: anthropic-ai
Disallow: /

Sitemap: ${new URL("/sitemap.xml", site)}
`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
