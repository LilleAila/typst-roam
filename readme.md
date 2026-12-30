# Typst-roam

This is an attempt at creating zettelkasten a workflow similar to [org-roam](https://github.com/org-roam/org-roam) and [org-roam-ui](https://github.com/org-roam/org-roam-ui) using typst as the markup language, independent of the text editor.

## Development

```sh
direnv allow # or nix develop
bun install
bun dev:frontend # start frontend
bun dev:backend # start backend
```

Running the app with nix:

```sh
TYPST_RAOM_NOTES_DIR="$(pwd)/notes" TYPST_ROAM_DB_URL="$(pwd)/dev.sqlite3" nix run
```

## Inspirations

- [org-roam](https://github.com/org-roam/org-roam)
- [org-roam-ui](https://github.com/org-roam/org-roam-ui)
- [obsidian](https://obsidian.md/)
- [quartz](https://quartz.jzhao.xyz/)
