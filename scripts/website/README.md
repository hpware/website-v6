# Website Publisher

Edit Markdown in the synced `Website` folder. Click **Publish website** in the plugin and sign in to the publisher. The server compares the digest of the synced notes and referenced images with the one sent by the plugin. The plugin retries for up to 30 seconds if sync is still in progress. It keeps a 30-minute session token in memory. Passwords are never written to the vault. The server uses the existing Git credentials and remote, a temporary index and a normal fast-forward push.

## Search and manage Markdown

Use **Search website notes** or the magnifying glass. Search covers filenames, folders, titles, properties and body text under `Website/`. Results show the latest 60 matches. Combine words and filters to narrow them down.

- `type:food 台北` finds reviews mentioning Taipei.
- `type:blog status:draft "home lab"` matches a phrase in drafts.
- `is:active status:published` finds published projects and contributions marked **Working on**. Use **Toggle working on** in a card to add or remove that category. Marking it active also clears **isUnmaintained**.
- `path:contributions/projects` narrows by folder or filename. Other types include `project`, `contribution`, `section`, `achievement` and `other`.
- `status:error` finds notes with invalid properties. **Check website notes** also checks image references, duplicate post URLs and contribution sections locally. It never uploads anything.
- `status:local` finds notes such as guides, templates and future sections. Only Markdown directly in Blog, Food, Achievements and Contributions/<group> can publish. Attachments can live elsewhere.

Use **New food draft**, **New blog draft**, **New project draft**, **New contribution draft** or **New achievement draft**. The contribution command lets you pick an existing group. Use **Change publishing status** on a note, then **Publish website** to apply the changes together.

Food and blog filenames share one URL space under `/blog/`. Use a unique lowercase filename. Both need title, description and pubDate in YYYY-MM-DD format. A review can include **rating** from 0 to 5, **location** and **priceRange** as text. Blog **tag** can be `homelab`, `security`, `dev`, `life` or `food`. Set **heroImage** to an attachment path or a quoted wikilink in either folder.

## Content

- `Blog/my-post.md` uses the existing Astro blog fields. Set title, description, pubDate and status. Keep lowercase filenames with digits, dashes or underscores. A filename sets the URL.
- `Achievements/my-award.md` uses title, year (four digits), status, optional order and icon (award, trophy, flag, scroll, code, graduation or building). The Markdown body supports links and images. The homepage groups entries by descending year, then ascending order and filename.
- `Contributions/projects/section.md` holds the heading, order and introduction. Other Markdown files in that folder are cards. Each card supports title, order, categories, isUnmaintained, anchor, and a list of links written as `Label | https://example.org`. Put the description in the body. Other contribution groups use the same structure.
- Only `status: published` sends content. Set `status: archived` to withdraw it. Drafts, missing status and deleted files leave the previous public copy alone. Renaming a published note requires archiving the old filename first.
- Embed PNG, JPEG, GIF, WebP or AVIF files with normal Markdown or `![[photo.png]]`. Blog or Food heroImage accepts a relative path or a quoted wikilink. Keep attachments synced, and use full vault paths for ambiguous names. Only referenced images are included. Existing website images are reused, new ones use a hash of the file contents. Old assets and Git history are retained.
- Treat vault writers as site authors. Published Markdown supports raw HTML. Keep private material out of published bodies.

## Extending publishing

Search automatically includes new folders. To publish another collection, add its path and draft rules in `obsidian/website-publisher/collections.ts`, its schema in `src/lib/websiteSchema.ts`, and a matching Astro collection, rendering and import logic. Update the plugin commands and test the import round trip. Deploy the plugin and publisher together so both compute the same snapshot.

## Setup

Use Node 24.2+ and the project’s pnpm dependencies. Run `node --test scripts/website/*.test.mjs` for local Git and import tests. To initialize a new folder once, run `node scripts/website/import.mjs "/path/to/vault/Website"`. The importer refuses to overwrite an existing folder.

Use Website Publisher 1.3.0 or newer on each editing device. The plugin targets the HTTPS origin in `obsidian/website-publisher/login.ts`. Run `pnpm plugin` and copy main.js and manifest.json from obsidian/website-publisher into the vault’s .obsidian/plugins/website-publisher folder. Enable Website Publisher in Community plugins. No Git credentials belong in Obsidian.

The systemd user service uses remoteTasker4’s paths. Create a private `~/.config/website-publisher` directory (mode 700). Set `PUBLISHER_HOST` in `server.env` to the server’s LAN address, install the upstream TLS key and certificate as `key.pem` and `cert.pem`, and proxy HTTPS to port 41846. Configure the account from two private single-line files outside the vault and remove them afterward. Restart the service after any credentials change to invalidate sessions. Disable and remove any old website-publisher.path unit during upgrade.

```sh
node scripts/website/auth.ts configure "$USERNAME_FILE" "$PASSWORD_FILE" "$HOME/.config/website-publisher/credentials.json"
pnpm exec esbuild scripts/website/server.ts --bundle --platform=node --format=esm --banner:js='import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' --outfile="$HOME/.local/share/website-publisher/server.mjs"
git update-ref refs/website/last HEAD ''
install -Dm644 -t "$HOME/.config/systemd/user" scripts/website/website-publisher.service
systemctl --user daemon-reload
systemctl --user enable --now website-publisher.service
```

The baseline must describe the content imported into the vault. If blog, food, achievement or contribution notes change independently on master, reconcile the affected notes first. After checking the vault against the fetched master, advance the baseline with `git update-ref refs/website/last origin/master`. For diagnostics use `journalctl --user -u website-publisher.service`. A successful push starts the normal deployment. Its result is separate from the push result.
