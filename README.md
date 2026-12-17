# Homepage

Source for [oscartegiffel.com](https://oscartegiffel.com) — Astro + TailwindCSS.

## Development

```sh
mise install      # Node + pnpm from mise.toml
pnpm install
pnpm dev          # local dev server
pnpm build        # astro check + tsc + astro build
pnpm check        # biome format + lint + organize imports
pnpm test         # vitest
```

## Public vault

`/apps/vault/` is a standalone reader for the curated wiki in the private
`oscarteg/journal-of-everything` repository. Each build uses one snapshot of
`main`. Publishing a new vault snapshot takes effect on the next site build;
there is no automatic rebuild when the vault repository changes.

Production requires `VAULT_GITHUB_APP_ID` and `VAULT_GITHUB_APP_PRIVATE_KEY`
(the PEM contents) for **CitadelAetheron**, with repository **Contents: read**
permission. Cloudflare Pages receives these through Terraform in `citadel`.
The build requests a short-lived installation token restricted to
`journal-of-everything` and `contents: read`, then revokes it after fetching.
Neither the key nor token is sent to the browser. Missing credentials or
failed downloads fail the build rather than publishing an empty or stale wiki.

For local development, point `VAULT_SOURCE_DIR` at an absolute path to
`3-resources/wiki` in a local copy of the vault, then run `pnpm dev` or
`pnpm build`. This override is rejected on Cloudflare Pages.

The publication allowlist lives in `src/apps/vault/lib/content.ts`.
It includes topic indexes, typed concept/entity/synthesis/comparison pages,
and source summaries in the named topics. PNG, JPEG, and WebP files explicitly
embedded by those documents from the vault's root `_attachments/` directory are
published inline after format checks, from the same immutable snapshot.
Journals, logs, raw captures, unreferenced attachments, frontmatter, and repository
history are not published. Links to
unpublished notes become plain text.
Adding a topic to the allowlist makes its eligible documents public.

Use ⌘K or Ctrl+K to focus search. Choose a topic to browse its notes or
narrow a query. The vault uses Astro’s `ClientRouter` and `transition:persist`
to keep the search sidebar mounted while navigating between notes.
The reader scrolls to the first match. Use the arrows or F3 and
Shift+F3 to cycle through matches in the note. The sidebar keeps its results
and scroll position. Links opened in a new tab carry the query and topic
in a fragment that clears on load.
Clear search resets the filter and highlights.

Pressing Enter or opening a result saves the query and topic
in this browser. The five most recent searches appear when the query and
topic are empty. Clear removes the saved history. Related notes are computed
at build time from published links, shared references and title words.

Search ranks titles and note contents, with excerpts and related results from
browser-local sentence embeddings. The build indexes only approved documents
and downloads a pinned MiniLM model plus its matching WASM runtime. These assets
are served by this site; queries never leave the browser. The first meaning-based
search downloads about 45 MB, which the browser can cache. Text search remains
available when inference cannot load. The compact model primarily targets English,
so exact text matches remain useful for other languages and technical terms.

## Committing & pushing with jj

This repo is colocated (jj layered over git). Trunk-based — work directly on `main`, no feature branches. Remote is `origin` pointing at GitHub.

### Daily flow

```sh
# 1. Inspect state
jj st                                  # working-copy diff
jj log                                  # recent revisions

# 2. Describe the current change (Conventional Commit message)
jj describe -m "feat: add work experience section"

# 3. Run checks before publishing
pnpm check && pnpm build

# 4. Start a new empty change on top, advance main, push
jj new
jj bookmark move main --to @-          # @- = the change you just described
jj git push -b main
```

### Pulling remote changes / rebasing

```sh
jj git fetch                            # fetch refs from origin
jj rebase -d main@origin                # rebase local work onto latest origin/main
```

### Splitting a change that grew too big

```sh
jj split                                # interactively choose hunks for the first commit
```

### Undo

```sh
jj op log                               # operation history
jj undo                                 # revert the last op (safe; jj keeps everything)
```

### Conventional Commits

`feat`, `fix`, `chore`, `refactor`, `ci`, `revert`. Append `!` for breaking changes (`feat(api)!: ...`). Lowercase descriptions; explain the *why* in the body when it isn't obvious.
