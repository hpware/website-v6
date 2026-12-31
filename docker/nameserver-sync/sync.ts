// Every 5 minutes, reads Technitium DNS servers and sends their stats to the website, for servers
// that Convex can't reach itself. Settings are in .env.example; SITE_URL is optional.
//
// To keep the image small this runs on QuickJS, which has no fetch, so curl makes the requests.
// Docs for std and os: https://bellard.org/quickjs/quickjs.html
import { getNameservers } from "../../src/lib/technitium";

interface QuickJsFile {
    puts(text: string): void;
    readAsString(): string;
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

// The token and body go through the environment, since other users can see a command's arguments.
function curl(args: string[], token: string, body = "") {
    const [read, write] = os.pipe();
    const pid = os.exec(
        [
            "curl", "-sS", "-m", "20",
            "--variable", "%token", "--expand-header", "Authorization: Bearer {{token}}",
            "--variable", "%body",
            ...args,
        ],
        { block: false, stdout: write, env: { ...std.getenviron(), token, body } },
    );
    os.close(write);
    const output = std.fdopen(read, "r");
    const text = output.readAsString();
    output.close();
    const [, status] = os.waitpid(pid, 0);
    if (status !== 0) throw new Error("request failed"); // curl already logged why
    return text;
}

async function sync() {
    const servers = await getNameservers(std.getenv("TECHNITIUM_SERVERS"), async (url, token) =>
        JSON.parse(curl(["-f", "--cacert", caPath, url], token)),
    );
    if (servers.length === 0) console.error("No servers to sync. Is TECHNITIUM_SERVERS set?");

    for (const server of servers) {
        if (!server.info) continue; // getNameservers already logged why
        try {
            const reply = curl(
                [
                    "-w", " %{http_code}", "-H", "Content-Type: application/json",
                    "--expand-data", "{{body}}", `${site}/api/nameservers/sync`,
                ],
                std.getenv("NAMESERVER_SYNC_TOKEN") ?? "",
                JSON.stringify(server),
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
