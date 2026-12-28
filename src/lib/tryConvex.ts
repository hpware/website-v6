type Convex = typeof import("./convex").convex;

/** Runs a Convex query for a page that should still work without it: null when Convex is down. */
export async function tryConvex<T>(query: (convex: Convex) => Promise<T[]>): Promise<T[] | null> {
    if (!import.meta.env.PUBLIC_CONVEX_URL) return [];
    try {
        const { convex } = await import("./convex");
        return await query(convex);
    } catch (error) {
        console.error("Failed to load from Convex", error);
        return null;
    }
}
