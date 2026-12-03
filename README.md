# DSH Excalidraw whiteboard

An Excalidraw whiteboard panel for the DeepSeek Harness Web GUI that aggregates
every whiteboard in the DSH profile, not just the current workspace.

Package name: `@halo1699/excalidraw-board` (published on npm; the same
package also installs from a Git URL or a local directory).

## Install

Requires a DSH profile with the Plugin Manager (`Plugins` in the Web sidebar).
Tested with DSH `0.2.2-rc.5`.

### From npm (recommended)

```text
@halo1699/excalidraw-board
```

Paste that into **Plugins → Add plugin**. The package ships the built
`client.js`, so nothing is compiled on the user's machine.

An npm install is the only source DSH can list versions for and update in
place: the plugin manager reads the published versions from the registry,
checks each one's `engines.dsh` against the running DSH, and replaces an
installed copy through **Plugins → Versions**. A Git install names no
versions, so it cannot do either.

### From a Git repository

1. Open **Plugins → Add plugin** in the DSH Web GUI.
2. Paste the repository address, for example:

   ```text
   https://github.com/halo1699/excalidraw-board
   ```

   `github:halo1699/excalidraw-board` and a Gitee/GitLab HTTPS address work too.
3. Choose **Install** (then **Enable now** if DSH asks). The repository already
   contains the built `client.js`, so no build step runs on the user's machine.
4. If the panel icon does not appear immediately, refresh the page once; DSH
   loads client plugins at page boot.

After a `git` install, DSH's **Versions** section does not apply; to update,
uninstall and install the new repository state again (or add the repository to
a plugin-market index, see below).

### From the plugin market (Discover tab)

This repository publishes a plugin market index, so DSH can offer the plugin
in its **Discover** tab and check for newer versions:

1. Open **Plugins → Discover** in the DSH Web GUI.
2. Add the index URL:

   ```text
   https://raw.githubusercontent.com/halo1699/excalidraw-board/main/market-index.json
   ```

3. Browse the entries and install one.

An index entry pins each version to a Git commit, so an installation is exact
and reproducible. When a newer version is published, the index reports it and
the Plugins page can update an installed copy in place.

The index is generated from the released tags by `tools/generate-index.mjs` and
validated against DSH's own `dsh-plugin-market-index` validator:

```bash
node tools/generate-index.mjs          # rewrite market-index.json
node tools/generate-index.mjs --check  # fail when it is out of date
```

### From a local checkout

```text
git clone <repo> dsh-excalidraw-board
```

Then **Plugins → Add plugin** and select the absolute directory, or pass that
directory as the install target. A linked directory needs `pnpm install` in
`build/` only when you want to rebuild `client.js` yourself.

### Uninstall

Turning the plugin off removes only the panel and the `excalidraw` tool. Your
`.excalidraw` files stay in the workspaces.

## What it does

- Adds a **Whiteboard** (白板) entry to the sidebar panel list. It opens as the
  central panel; **Back to chat** (返回对话) returns to the Conversation.
- **Automatically discovers** `.excalidraw` files in:
  - every Workspace registered in DSH (`workspaceRegistry`), including nested
    folders such as `excalidraw/`, `参考模板/`, or the workspace root;
  - every live session working directory that is not already covered by a
    Workspace;
  - an optional configured `storageDir` (legacy installations).
- The left rail groups drawings by workspace (most recently edited first),
  collapses groups, and searches by name/path/workspace. Inside a workspace the
  drawings are shown as a **collapsible folder tree** that follows the real
  directory layout: folders are rows of their own with a chevron, a folder icon
  and the number of drawings inside, and each level is indented one step with a
  vertical guide line per ancestor level. The header shows the active workspace
  of the open drawing.
- The editor is [Excalidraw](https://github.com/excalidraw/excalidraw) 0.18.0,
  bundled locally with its own React island. It supports drawing, text, shapes,
  images, export, and the Excalidraw library.
- **The embedded editor's edge chrome is hidden**: the panel has its own bar and
  rail, so the editor's own bottom-left cluster (undo/redo, whose tooltip reads
  撤销/重做), the zoom controls, the sidebar trigger, the "keep sidebar open"
  toggle, the whole footer, the top-right buttons and the tool hint strip only
  duplicate what the panel offers. The rules are scoped to the panel's own
  canvas host, so no other editor on the page is affected. The keyboard
  shortcuts still work: undo/redo `Ctrl`/`Cmd`+`Z` and `Ctrl`/`Cmd`+`Y`, zoom
  `Ctrl`+wheel and `Ctrl`+`0`, the command palette `Ctrl`/`Cmd`+`/`.
- Edits autosave (debounced) to disk. The panel re-reads a board when the file
  changes on disk (for example after the agent saves it) and refreshes the list
  every 15 s, on window focus, and on demand.
- The panel follows DSH live: Excalidraw switches light/dark with
  `theme/change`, the UI language follows `locale/change`, and the last opened
  drawing is restored from local storage.
- A board is addressed by a stable id derived from its absolute path, so two
  workspaces can hold files with the same name without ambiguity.

## Storage

Drawings are plain `.excalidraw` JSON files. New boards created from the tool go
to `<workspace>/excalidraw/` (`subdir`) of the calling session's workspace. The
panel's create dialog defaults to the open drawing's workspace, then the last
used workspace, and can pick any workspace. Any `.excalidraw` file already
present anywhere inside a workspace is listed and editable in place.

Workspace scans skip heavy/irrelevant folders (`node_modules`, `.git`, `dist`,
`build`, `out`, `.cache`, …), stay within 6 directory levels, and cap at 20 000
entries per workspace. A scan cache keyed by the workspace set keeps the
15-second refresh cheap.

Every workspace is listed, including empty ones; an empty group offers
“New drawing in this workspace” so a board can be created there directly.

## Concurrent edits

The panel sends the file modification time it loaded as `baseMtime` with each
save. If the file changed on disk first (for example the agent saved it), the
host answers `409 conflict` and the panel asks whether to reload the disk
version or overwrite it. Saves also use an atomic temp-file rename, and a save
failure never traps the panel: **Discard changes** clears the unsaved graph so
another board can be opened or the panel closed. Closing the page while edits
are pending prompts the browser's unsaved-changes warning.

## Configuration

Optional keys in `cordis.patch.yml`:

| key | meaning | default |
|---|---|---|
| `storageDir` | extra folder treated as a root (legacy) | none |
| `subdir` | folder used when creating a drawing | `excalidraw` |
| `cacheMs` | minimum interval between workspace rescans | `2000` |

## Agent tool

The `excalidraw` tool exposes the same index to the agent. `list` aggregates
every workspace and returns stable ids; `read`, `save`, `delete` and `rename`
take `id` (recommended) or a unique `name`.

| action | parameters | result |
|---|---|---|
| `list` | optional `query`, `root` | `{ roots, drawings }` with ids and absolute paths |
| `read` | `id` or `name` | `{ id, name, relPath, content, … }` |
| `save` | `id` + `content`, or `name` + `content` + optional `root`/`dir` | saved entry |
| `create` | `name`, optional `root`, `dir` | created entry |
| `delete` | `id` or `name` | `{ ok, id, name, rootTitle }` |
| `rename` | `id` or `name`, `to` | `{ ok, id, name, rootTitle }` |

`root` accepts a workspace id, absolute path, or workspace title. Without it,
the calling session's workspace is used.

## Local HTTP routes

The panel talks to the host through `/local/excalidraw` (`/state`, `/doc`,
`/rename`, `/hello`, `/diag`). `/doc` answers `404` for an unknown id and `409`
when a save's `baseMtime` is stale. `/diag` reports the discovered roots and the
client module row and is useful when the panel does not load.

## Build from source

The built `client.js` is committed, so end users never build. To change the
panel or upgrade Excalidraw:

```bash
cd build
pnpm install        # or: npm install
node build.mjs      # writes ../client.js
```

`build.mjs` is cross-platform (it resolves the esbuild binary for the current
OS/arch) and reads the module id from `../package.json`, so renaming the package
only requires rebuilding. Node.js 18 or newer is recommended.

## Security and privacy

- The host scans every directory DSH registers as a Workspace (plus live
  session directories and an optional `storageDir`) for `.excalidraw` files
  only; it never uploads them.
- The panel's local API is served by DSH's own web server at
  `/local/excalidraw`, with a same-origin check. It is not exposed on a
  separate port.
- Saves write inside the selected workspace with an atomic temp-file rename.
  Deleting a board deletes its file.
- The only outbound requests are Excalidraw's font/CSS assets from
  `registry.npmmirror.com` / `cdn.jsdelivr.net`; there is no telemetry.

## Known limitations

- Editor fonts (handwriting, CJK, and other Excalidraw fonts) load on first use
  from a public CDN (`registry.npmmirror.com`, falling back to
  `jsdelivr.net`); without network access the editor falls back to system
  fonts.
- File changes are observed by polling the workspace index (15 s in the panel),
  not by filesystem watchers.
- Renaming or deleting the open board from outside the panel closes it when the
  next refresh notices the file is gone.

## License

MIT. See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md);
bundled Excalidraw, React and ReactDOM are MIT-licensed, with texts under
`licenses/`.
