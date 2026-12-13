# Typst-roam

This is an attempt at creating zettelkasten a workflow similar to [org-roam](https://github.com/org-roam/org-roam) and [org-roam-ui](https://github.com/org-roam/org-roam-ui) using typst as the markup language, independent of the text editor.

## Development

```sh
direnv allow # or nix develop
bun install
bun dev:frontend # start frontend
bun dev:backend # start backend
```

## Roadmap

- [x] ~~implement tinymist LSP client bun backend~~ implement [typst-ts](https://myriad-dreamin.github.io/typst.ts/cookery/introduction.html)-based bun backend. (sugin `typst-ts-node-compiler` on the backend)
- [x] auto-reload when file changes
- [x] index note metadata and links to database
- [x] make a frontend for this
- [ ] add more zettel related features to frontend
- [x] vim plugin to search and insert links
- [ ] render an interactive force graph with [force-graph](https://github.com/vasturiano/force-graph) (similar to org-roam-ui or obsidian)
- [ ] proper configuration and ensure required dirs and files exist
