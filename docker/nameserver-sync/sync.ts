// Every 5 minutes, reads Technitium DNS servers and sends their stats to the website, for servers
// that Convex can't reach itself. Settings are in .env.example; SITE_URL is optional.
//
// To keep the image small this runs on QuickJS, which has no fetch, so curl makes the requests.
// Docs for std and os: https://bellard.org/quickjs/quickjs.html
import { getNameservers, getTopClients, parseConfig, type AsnQueries, type GetJson } from "../../src/lib/technitium";
import { findNetworks } from "./asn";

interface QuickJsFile {
    puts(text: string): void;
    readAsString(): string;
    getline(): string | null;
    close(): void;
}

declare const std: {
    err: QuickJsFile;
    getenv(name: string): string | undefined;
    getenviron(): Record<string, string>;
    loadFile(path: string): string | null;
    open(path: string, mode: string): QuickJsFile;
    fdopen(fd: number, mode: string): QuickJsFile;
};
declare const os: {
    pipe(): [read: number, write: number];
    close(fd: number): void;
    exec(args: string[], options: { block: false; stdout: number; env: Record<string, string> }): number;
    waitpid(pid: number, options: number): [pid: number, status: number];
    sleep(ms: number): void;
};

// QuickJS only has console.log.
console.error = (...args: unknown[]) => std.err.puts(`${args.join(" ")}\n`);

const site = std.getenv("SITE_URL") ?? "https://yuanhau.com";

// Certificates in /certs.pem are trusted for the DNS servers only, not for the website.
const caPath = "/tmp/ca.pem";
const caFile = std.open(caPath, "w");
caFile.puts(`${std.loadFile("/etc/ssl/certs/ca-certificates.crt") ?? ""}\n${std.loadFile("/certs.pem") ?? ""}`);
caFile.close();

function run<T>(args: string[], readOutput: (output: QuickJsFile) => T, env: Record<string, string> = {}): T {
    const [read, write] = os.pipe();
    const pid = os.exec(args, { block: false, stdout: write, env: { ...std.getenviron(), ...env } });
    os.close(write);
    const output = std.fdopen(read, "r");
    const result = readOutput(output);
    output.close();
    const [, status] = os.waitpid(pid, 0);
    if (status !== 0) throw new Error(`${args[0]} failed`); // It already logged why
    return result;
}

// The token and body go through the environment, since other users can see a command's arguments.
function curl(args: string[], token: string, body = "") {
    return run(
        [
            "curl", "-sS", "-m", "20",
            "--variable", "%token", "--expand-header", "Authorization: Bearer {{token}}",
            "--variable", "%body",
            ...args,
        ],
        (output) => output.readAsString(),
        { token, body },
    );
}

const getJson: GetJson = async (url, token) => JSON.parse(curl(["-f", "--cacert", caPath, url], token));

const HOUR = 60 * 60_000;
const databasePath = "/tmp/ip2asn.tsv.gz";
let databaseTime = 0;
let asnsTime = 0;
const asnsByServer = new Map<string, AsnQueries[]>();
const excludedIps = (std.getenv("EXCLUDE_IPS") ?? "").split(",").map((ip) => ip.trim());

// Reading the database takes about 10 seconds, so this runs once an hour instead of on every sync.
async function updateAsns(config: string | undefined) {
    if (Date.now() - asnsTime < HOUR) return;
    if (Date.now() - databaseTime > 24 * HOUR) {
        run(
            ["curl", "-sSfL", "-m", "120", "-o", databasePath, "https://iptoasn.com/data/ip2asn-combined.tsv.gz"],
            () => {},
        );
        databaseTime = Date.now();
    }
    for (const server of parseConfig(config)) {
        const clients = (await getTopClients(server, getJson)).filter(({ name }) => !excludedIps.includes(name));
        const networks = run(["zcat", databasePath], (output) => {
            const found = findNetworks(clients.map(({ name }) => name), () => output.getline());
            while (output.getline() !== null); // Or zcat fails because nobody reads the rest
            return found;
        });
        const totals = new Map<number, AsnQueries>();
        for (const { name: ip, hits } of clients) {
            const network = networks.get(ip);
            if (!network) continue;
            const { asn, name } = network;
            const total = totals.get(asn) ?? { asn, name: name.slice(0, 100), queries: 0 };
            total.queries += hits;
            totals.set(asn, total);
        }
        asnsByServer.set(server.name, [...totals.values()].sort((a, b) => b.queries - a.queries));
    }
    asnsTime = Date.now();
}

async function sync() {
    const config = std.getenv("TECHNITIUM_SERVERS");
    const servers = await getNameservers(config, getJson);
    if (servers.length === 0) console.error("No servers to sync. Is TECHNITIUM_SERVERS set?");
    try {
        await updateAsns(config);
    } catch (error) {
        console.error("Networks not updated:", error instanceof Error ? error.message : "failed");
    }

    for (const server of servers) {
        if (!server.info) continue; // getNameservers already logged why
        try {
            const reply = curl(
                [
                    "-w", " %{http_code}", "-H", "Content-Type: application/json",
                    "--expand-data", "{{body}}", `${site}/api/nameservers/sync`,
                ],
                std.getenv("NAMESERVER_SYNC_TOKEN") ?? "",
                JSON.stringify({ name: server.name, info: { ...server.info, asns: asnsByServer.get(server.name) } }),
            );
            if (!reply.endsWith(" 200")) {
                throw new Error(`website replied HTTP ${reply.slice(-3)}: ${reply.slice(0, -4).slice(0, 100)}`);
            }
            console.log(`${server.name}: synced`);
        } catch (error) {
            console.error(`${server.name}:`, error instanceof Error ? error.message : "sync failed");
        }
    }
}

while (true) {
    await sync();
    os.sleep(5 * 60_000);
}
