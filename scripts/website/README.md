# Website Publisher

Edit Markdown in the synced `Website` folder. After sync finishes, check **Publish website** in `Website/Publish.md`. The publisher writes the result there. The optional plugin adds a ribbon button and commands to create drafts. The button includes a digest of the notes and referenced images so the server waits for the same snapshot.

## Content

- `Blog/my-post.md` uses the existing Astro blog fields. Set title, description, pubDate and status. Keep lowercase filenames with digits, dashes or underscores. A filename sets the URL.
- `Contributions/projects/section.md` holds the heading, order and introduction. Other Markdown files in that folder are cards. Each card supports title, order, categories, isUnmaintained, anchor, and a list of links written as `Label | https://example.org`. Put the description in the body. Other contribution groups use the same structure.
- Only `status: published` sends content. Set `status: archived` to withdraw it. Drafts, missing status and deleted files leave the previous public copy alone. Renaming a published note requires archiving the old filename first.
- Embed PNG, JPEG, GIF, WebP or AVIF files with normal Markdown or `![[photo.png]]`. Blog heroImage accepts a relative path or a quoted wikilink. Keep attachments synced, and use full vault paths for ambiguous names. Only referenced images are included. Existing website images are reused, new ones use a hash of the file contents. Old assets and Git history are retained.
- Treat vault writers as site authors. Published Markdown supports raw HTML. Keep private material out of published bodies.

## Setup

Use Node 24.2+ and the project’s pnpm dependencies. Run `node --test scripts/website/publish.test.mjs` for local Git and import tests. To initialize a new folder once, run `node scripts/website/import.mjs "/path/to/vault/Website"`. The importer refuses to overwrite an existing folder. Add `Publish.md` with a single line `- [ ] Publish website`.

For the optional plugin, run `pnpm plugin` and copy main.js and manifest.json from obsidian/website-publisher into the vault’s .obsidian/plugins/website-publisher folder. Enable Website Publisher in Community plugins. No Git credentials belong in Obsidian.

The included systemd user units use remoteTasker4’s paths. The service uses the existing Git credentials and remote, a temporary index, and a normal fast-forward push. Install a reviewed copy of the worker from the repository root.

```sh
pnpm exec esbuild scripts/website/publish.mjs --bundle --platform=node --format=esm --banner:js='import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' --outfile="$HOME/.local/share/website-publisher/publish.mjs"
git update-ref refs/website/last HEAD ''
install -Dm644 -t "$HOME/.config/systemd/user" scripts/website/website-publisher.path scripts/website/website-publisher.service
systemctl --user daemon-reload
systemctl --user enable --now website-publisher.path website-publisher.service
```

The baseline must describe the content imported into the vault. If blog or contribution notes change independently on master, reconcile the affected notes first. After checking the vault against the fetched master, advance the baseline with `git update-ref refs/website/last origin/master`. For diagnostics use `journalctl --user -u website-publisher.service`. A successful push starts the normal deployment. Its result is separate from the push result.
