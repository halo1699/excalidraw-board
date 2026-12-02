# Third-party notices

`client.js` bundles the following MIT-licensed code. Their license texts are
kept in `licenses/`.

| Component | Version | License | Source |
|---|---|---|---|
| Excalidraw | 0.18.0 | MIT | https://github.com/excalidraw/excalidraw |
| React | 18.3.1 | MIT | https://github.com/facebook/react |
| ReactDOM | 18.3.1 | MIT | https://github.com/facebook/react |

`esbuild` 0.25.0 (MIT, https://github.com/evanw/esbuild) is used only to build
the bundle and is not redistributed in `client.js`.

## Fonts and CDN assets

The editor's handwriting/CJK fonts and the Excalidraw stylesheet's font files
are **not** redistributed. They are loaded at runtime from
`registry.npmmirror.com` (falling back to `cdn.jsdelivr.net`) and remain under
their own licenses. Without network access, Excalidraw falls back to system
fonts.

## Artwork

`icon.svg` is original artwork for this plugin.
