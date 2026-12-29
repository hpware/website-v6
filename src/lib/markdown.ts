import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import { prefersMarkdown } from "./prefersMarkdown";

export function htmlToMarkdown(html: string): string {
    const converter = new TurndownService({
        headingStyle: "atx",
        codeBlockStyle: "fenced",
        bulletListMarker: "-",
    });
    converter.use(gfm);
    converter.remove((node) => node.hasAttribute("hidden") || node.getAttribute("aria-hidden") === "true");
    converter.remove(["head", "header", "footer", "nav", "script", "style", "button", "input", "select", "textarea"]);
    return `${converter.turndown(html).trim()}\n`;
}

export async function negotiateMarkdown(request: Request, response: Response): Promise<Response> {
    if (!['GET', 'HEAD'].includes(request.method) ||
        response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "text/html" ||
        response.status < 200 || response.status >= 300) {
        return response;
    }

    const headers = new Headers(response.headers);
    const vary = (headers.get("Vary") ?? "").split(",").map((value) => value.trim()).filter(Boolean);
    if (!vary.some((value) => value === "*" || value.toLowerCase() === "accept")) {
        vary.push("Accept");
    }
    headers.set("Vary", vary.join(", "));

    if (!prefersMarkdown(request.headers.get("Accept"))) {
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }

    headers.set("Content-Type", "text/markdown; charset=utf-8");
    for (const name of ["Content-Length", "Content-Encoding", "ETag", "Content-MD5"]) {
        headers.delete(name);
    }
    const body = request.method === "HEAD" ? null : htmlToMarkdown(await response.text());
    return new Response(body, { status: response.status, statusText: response.statusText, headers });
}
