// Reads Technitium DNS servers and sends their stats to the website, for servers that Convex
// can't reach itself. Run it every 5 minutes on a machine that can reach them:
//   bun scripts/sync-nameservers.mjs
// or use the container in docker/nameserver-sync, which does that for you.
// Environment:
//   TECHNITIUM_SERVERS     [{"name":"ns1","url":"http://10.0.0.2:5380","token":"..."}]
//   NAMESERVER_SYNC_TOKEN  Same value as on the website
//   SITE_URL               Optional, defaults to https://yuanhau.com
import { getNameservers } from "../src/lib/technitium.ts";

const site = process.env.SITE_URL ?? "https://yuanhau.com";
const servers = await getNameservers(process.env.TECHNITIUM_SERVERS);
if (servers.length === 0) {
    console.error("No servers to sync. Is TECHNITIUM_SERVERS set?");
    process.exitCode = 1;
}

for (const { name, info } of servers) {
    if (!info) {
        process.exitCode = 1; // getNameservers already logged why
        continue;
    }
    const response = await fetch(new URL("/api/nameservers/sync", site), {
        method: "POST",
        headers: {
            Authorization: `Bearer ${process.env.NAMESERVER_SYNC_TOKEN}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, info }),
    });
    if (response.ok) {
        console.log(`${name}: synced`);
    } else {
        console.error(`${name}: ${response.status} ${await response.text()}`);
        process.exitCode = 1;
    }
}
