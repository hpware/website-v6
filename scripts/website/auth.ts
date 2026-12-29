import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

export interface Credentials {
    username: string;
    salt: string;
    hash: string;
}

function derive(password: string, salt: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scrypt(password, salt, 64, { N: 65536, maxmem: 96 * 1024 * 1024 }, (error, key) => {
            if (error) reject(error);
            else resolve(key);
        });
    });
}

export async function credentials(username: string, password: string): Promise<Credentials> {
    if (!username.trim() || password.length < 8 || password.length > 512) {
        throw new Error("Provide a username and a password with 8 to 512 characters.");
    }
    const salt = randomBytes(16).toString("hex");
    return { username, salt, hash: (await derive(password, salt)).toString("hex") };
}

export class Sessions {
    private readonly tokens = new Map<string, number>();
    private attempts: number[] = [];
    private readonly account: Credentials;

    constructor(account: Credentials) {
        this.account = account;
    }

    async login(username: string, password: string) {
        const now = Date.now();
        this.attempts = this.attempts.filter(time => time > now - 60_000);
        if (this.attempts.length >= 8) return { status: 429 };
        this.attempts.push(now);
        const key = await derive(password, this.account.salt);
        if (!timingSafeEqual(key, Buffer.from(this.account.hash, "hex")) || username !== this.account.username) {
            return { status: 401 };
        }
        const token = randomBytes(32).toString("hex");
        this.tokens.set(token, now + 30 * 60_000);
        for (const [id, expiry] of this.tokens) if (expiry <= now) this.tokens.delete(id);
        return { status: 200, token };
    }

    valid(header: string | undefined) {
        if (!header?.startsWith("Bearer ")) return false;
        return (this.tokens.get(header.slice(7)) ?? 0) > Date.now();
    }
}

if (import.meta.main && process.argv[2] === "configure") {
    const [userFile, passwordFile, destination] = process.argv.slice(3);
    const read = (path: string) => readFileSync(path, "utf8").replace(/\r?\n$/, "");
    const account = await credentials(read(userFile), read(passwordFile));
    writeFileSync(destination, JSON.stringify(account), { mode: 0o600 });
}
