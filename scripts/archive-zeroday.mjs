// pnpm archive:zeroday [saved-profile-page.html ...]
// With no files, fetch hw49's public listing pages. Keep older snapshots on refresh.
import { readFile, writeFile } from "node:fs/promises";
import { parseHTML } from "linkedom";

const profile = "https://zeroday.hitcon.org/user/hw49/vulnerability";
const archive = new URL("../src/data/hitcon-zeroday.json", import.meta.url);
const existing = JSON.parse(await readFile(archive, "utf8"));
const reports = new Map(existing.map(report => [report.id, report]));

function importPage(html) {
    const { document } = parseHTML(html);
    const heading = [...document.querySelectorAll("h2")].find(node =>
        /^Vulnerabilities reported by hw49\s*:$/.test(node.textContent.trim())
    );
    if (!heading) throw new Error("Expected hw49's public report list");

    const ids = [];
    for (const link of document.querySelectorAll("h4 a[href]")) {
        const url = new URL(link.getAttribute("href"), profile);
        const id = url.pathname.match(/^\/vulnerability\/(ZD-\d{4}-\d{5})\/?$/)?.[1];
        if (!id || url.origin !== new URL(profile).origin) continue;

        const row = link.closest("li");
        const fields = new Map();
        for (const item of row?.querySelectorAll("li") ?? []) {
            const match = item.textContent.trim().match(/^([^:]+):\s*(.+)$/s);
            if (match) fields.set(match[1].trim(), match[2].trim());
        }
        const title = link.textContent.trim();
        const vendor = fields.get("Vendor")?.split(" a.k.a. ")[0].trim() ?? "";
        const date = fields.get("Date")?.replaceAll("/", "-");
        const risk = fields.get("Risk");
        const status = fields.get("Status");
        if (fields.get("HZD Code") !== id || !title || !risk || !status ||
            !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            (fields.has("Reported by") && fields.get("Reported by") !== "hw49")) {
            throw new Error(`Unexpected listing for ${id}`);
        }
        reports.set(id, { id, title, vendor, date, risk, status, reporter: "hw49" });
        ids.push(id);
    }
    if (!ids.length) throw new Error("No listings found");
    return ids;
}

const files = process.argv.slice(2);
if (files.length) {
    for (const file of files) importPage(await readFile(file, "utf8"));
} else {
    const seen = new Set();
    for (let page = 1; ; page++) {
        const response = await fetch(page === 1 ? profile : `${profile}/page/${page}`, { redirect: "error" });
        if (page > 1 && response.status === 404) break;
        if (!response.ok) throw new Error(`HITCON returned ${response.status}. Supply saved hw49 listing HTML files instead.`);
        const ids = importPage(await response.text());
        if (ids.some(id => seen.has(id))) throw new Error("Repeated listing while paging");
        for (const id of ids) seen.add(id);
        if (ids.length < 10) break;
    }
}

const sorted = [...reports.values()].sort((a, b) => b.id.localeCompare(a.id));
await writeFile(archive, JSON.stringify(sorted, null, 2) + "\n");
console.log(`Archived ${sorted.length} hw49 listings`);
