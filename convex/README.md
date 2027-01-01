# Welcome to your Convex functions directory!

Write your Convex functions here.
See https://docs.convex.dev/functions for more.

A query function that takes two arguments looks like:

```ts
// convex/myFunctions.ts
import { query } from "./_generated/server";
import { v } from "convex/values";

export const myQueryFunction = query({
  // Validators for arguments.
  args: {
    first: v.number(),
    second: v.string(),
  },

  // Function implementation.
  handler: async (ctx, args) => {
    // Read the database as many times as you need here.
    // See https://docs.convex.dev/database/reading-data.
    const documents = await ctx.db.query("tablename").collect();

    // Arguments passed from the client are properties of the args object.
    console.log(args.first, args.second);

    // Write arbitrary JavaScript here: filter, aggregate, build derived data,
    // remove non-public properties, or create new objects.
    return documents;
  },
});
```

Using this query function in a React component looks like:

```ts
const data = useQuery(api.myFunctions.myQueryFunction, {
  first: 10,
  second: "hello",
});
```

A mutation function looks like:

```ts
// convex/myFunctions.ts
import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const myMutationFunction = mutation({
  // Validators for arguments.
  args: {
    first: v.string(),
    second: v.string(),
  },

  // Function implementation.
  handler: async (ctx, args) => {
    // Insert or modify documents in the database here.
    // Mutations can also read from the database like queries.
    // See https://docs.convex.dev/database/writing-data.
    const message = { body: args.first, author: args.second };
    const id = await ctx.db.insert("messages", message);

    // Optionally, return a value from your mutation.
    return await ctx.db.get(id);
  },
});
```

Using this mutation function in a React component looks like:

```ts
const mutation = useMutation(api.myFunctions.myMutationFunction);
function handleButtonPress() {
  // fire and forget, the most common way to use mutations
  mutation({ first: "Hello!", second: "me" });
  // OR
  // use the result once the mutation has completed
  mutation({ first: "Hello!", second: "me" }).then((result) =>
    console.log(result),
  );
}
```

Use the Convex CLI to push your functions to a deployment. See everything
the Convex CLI can do by running `npx convex -h` in your project root
directory. To learn more, launch the docs with `npx convex docs`.

## Blog comments on v5 and v6

Both sites use the blog slug as `comments.article_id`. The English and Traditional Chinese routes share one discussion. Existing rows need no migration.

1. Deploy the schema and functions from this checkout to the shared Convex deployment before releasing the v6 frontend. Redeploying the older v5 functions could drop the v6 endpoints and ownership checks.
2. Set `PUBLIC_CONVEX_URL` for the Astro build and use the same `ADMIN_API_SECRET` on the Astro server and Convex as the existing admin features.
3. Set `BETTER_AUTH_URL` to the site origin and `BETTER_AUTH_SECRET` to a separate random secret of at least 32 bytes on the Astro server. Configure a GitHub OAuth app with callback URL `<site origin>/api/auth/callback/github`. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` on the Astro server. Without these sign-in settings the list stays readable.
4. Run `bun test scripts/comments.test.mjs scripts/comment-auth.test.mjs` for local Convex and mocked OAuth checks.

The legacy v5 client supplies a Clerk ID without a token. Its original create and delete endpoints remain unauthenticated for legacy IDs. The v6 UI labels these authors as readers. The v6 server verifies Better Auth sessions and stores GitHub owners as `github:<numeric ID>` in the shared owner field. Only that owner can delete a v6 comment. A full migration of legacy permissions requires updating the v5 client.
