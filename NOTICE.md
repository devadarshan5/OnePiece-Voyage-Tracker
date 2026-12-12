# Notice: what the MIT licence covers, and what it does not

This is an **unofficial fan guide**. It is not made, endorsed or checked by the creators or publishers of One Piece.

## What belongs to the people who made One Piece

*One Piece*, its characters, names, episode and movie titles, story and logos belong to their owners:
**Eiichiro Oda / Shueisha** and **Toei Animation** (and other rights holders in each country).
Nothing in this repository gives you any right to them. The guide only lists *where* to watch, in what order, and says which episodes to skip. It contains no episodes, no scans, no video and no pictures taken from the series or the manga.

The one exception is the small tab icon (the Straw Hat Jolly Roger). The site's owner supplied the original picture (`src/static/source/favicon-original.jpg`); the three icon files in `src/static/` (`favicon-32.png`, `icon-192.png`, `apple-touch-icon.png`) are made from it. It is part of One Piece, so it is **not** covered by the MIT licence. If a rights holder ever asks for it to be removed, replace the source picture with your own and run `npm run images` (steps are at the top of `scripts/make-images.js`). The link-preview picture (`og.jpg`) is drawn from the site's own artwork and text only.

## What the MIT licence (the `LICENSE` file) does cover

Everything the site's author wrote or drew for this project: the build scripts, the page scripts and styles, the YAML data files, the translations, and the artwork that is drawn in code (`scripts/art.js`). You may use, copy and change these freely, as long as the licence text stays with them.

## Things this project uses but does not own

| What | Where it comes from | Terms |
|---|---|---|
| Fonts (Crimson Pro, Pirata One, Noto Serif Tamil) | Google Fonts, loaded from Google's servers when you visit | Open fonts under the SIL Open Font License |
| `js-yaml` | npm package, used when building | MIT |
| `esbuild` | npm package, used when building (makes the files smaller) | MIT |
| `playwright`, `axe-core` | npm packages, used only by the tests | Apache-2.0 and MPL-2.0 |

Episode numbers and air dates mentioned in the guide are facts. The weekly check reads public episode lists (Wikipedia) only to *compare numbers*; nothing is copied from them into the site.

## Reporting a problem

If you are a rights holder and want something changed, open an issue on the repository and it will be dealt with promptly.
