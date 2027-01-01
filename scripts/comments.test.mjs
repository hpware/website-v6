import { test, expect, beforeEach, afterEach } from "bun:test";
import { convexTest } from "convex-test";
import schema from "../convex/schema.ts";
import { api } from "../convex/_generated/api.js";

const previous = process.env.ADMIN_API_SECRET;
const secret = crypto.randomUUID();
const post = { secret, githubId: "42", slug: "first", author: "reader", comment: " Hello " };
const legacy = { article_id: "first", clerk_user: "user_abc", comment: "Earlier" };
const paginationOpts = { numItems: 20, cursor: null };
let t;

beforeEach(() => {
    process.env.ADMIN_API_SECRET = secret;
    t = convexTest(schema, {
        "../convex/_generated/api.js": () => import("../convex/_generated/api.js"),
        "../convex/comments.ts": () => import("../convex/comments.ts"),
    });
});
afterEach(() => {
    if (previous === undefined) delete process.env.ADMIN_API_SECRET;
    else process.env.ADMIN_API_SECRET = previous;
});

test("v5 and v6 share a slug, including replies across pages", async () => {
    const id = await t.mutation(api.comments.post, post);
    expect((await t.query(api.comments.listByArticle, { article_id: "first" }))[0].comment).toBe("Hello");
    await t.mutation(api.comments.create, { ...legacy, parent_id: id });
    const first = await t.query(api.comments.page, { slug: "first", paginationOpts: { numItems: 1, cursor: null } });
    expect(first.page[0].quote).toBe("Hello");
    const next = await t.query(api.comments.page, { slug: "first", paginationOpts: { numItems: 1, cursor: first.continueCursor } });
    expect(next.page[0].author).toBe("reader");
    expect((await t.query(api.comments.page, { slug: "other", paginationOpts })).page).toEqual([]);
    await expect(t.mutation(api.comments.create, { ...legacy, article_id: "other", parent_id: id })).rejects.toThrow("Invalid parent");
});

test("v6 ownership cannot be claimed or deleted by the legacy client", async () => {
    await expect(t.mutation(api.comments.post, { ...post, secret: "wrong" })).rejects.toThrow("Unauthorized");
    const id = await t.mutation(api.comments.post, post);
    await expect(t.mutation(api.comments.create, { ...legacy, clerk_user: "github:42" })).rejects.toThrow();
    await expect(t.mutation(api.comments.remove, { id })).rejects.toThrow("Unauthorized");
    await expect(t.mutation(api.comments.deleteOwn, { secret, id, githubId: "7" })).rejects.toThrow("Unauthorized");
    await t.mutation(api.comments.deleteOwn, { secret, id, githubId: "42" });
    expect(await t.query(api.comments.listByArticle, { article_id: "first" })).toEqual([]);
});

test("reject blank, oversized and rapid repeat posts", async () => {
    for (const comment of ["  ", "x".repeat(2001)]) {
        await expect(t.mutation(api.comments.post, { ...post, comment })).rejects.toThrow("Invalid comment");
    }
    await t.mutation(api.comments.post, post);
    await expect(t.mutation(api.comments.post, post)).rejects.toThrow("Too fast");
});

test("v6 replies attach to a top-level v5 comment in the same thread", async () => {
    const parent_id = await t.mutation(api.comments.create, legacy);
    await expect(t.mutation(api.comments.post, { ...post, slug: "other", parent_id })).rejects.toThrow("Invalid parent");
    const reply = await t.mutation(api.comments.post, { ...post, parent_id });
    const rows = await t.query(api.comments.listByArticle, { article_id: "first" });
    expect(rows.find(row => row._id === reply).parent_id).toBe(parent_id);
    await expect(t.mutation(api.comments.post, { ...post, parent_id: reply })).rejects.toThrow("Invalid parent");
});
