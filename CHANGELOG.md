# Changelog

What changed in each version of the guide. The newest version is at the top. The version number is the one in `package.json`; it is shown in the footer of every page. (When you change the guide, add a few lines here. See `docs/UPDATING.md`.)

## 1.2.0 - 2026-12-12

### New for readers
- **Back up and share your progress:** save your ticks as a small file and load it on another phone or laptop, or copy a *Share my progress link* (`#progress=…`) that restores them. Loading asks whether to *Add to mine* or *Replace*.
- **Settings** tab in the side menu: language, sound, spoiler fog on/off, light/dark/auto theme, reduced motion, save for offline use, back up, and reset, all in one place.
- **Search** across every step (for example "Strong World" or "episode 800"). It never reveals the name of a saga you haven't reached.
- **Keyboard shortcuts** (press **?** to see them) and **Xbox controller** navigation: move between steps and mark one done.
- **Light theme** (and an *Auto* mode that follows your device).
- **First visit in your language:** the site picks your browser's language the first time and remembers your choice after that.
- **Printable checklist** page (`print.html`, linked in the footer) for paper lovers.
- **Up next** box on every saga page: your next three steps, with a *Mark done* button.
- The page **remembers where you scrolled** on each saga page.
- **Works offline** once visited (including the fonts); *Save for offline use* in Settings keeps a whole language.
- A **404 page** in the site's own style.

### Reading comfort and accessibility
- *Reduce motion* now covers everything: page wipe, ship bobbing, fog and grain drift.
- Screen-reader pass: spoiler fog is announced, the ship and decorative artwork are skipped, the side menu is a proper window with the keyboard kept inside it, a "skip to content" link, one clear page title and main area, every checkbox is named after its step.
- Colour contrast checked in both themes (`npm run check:contrast`); three tag colours (Special, Rewatch, Minor spoilers) darkened slightly where they were a little too faint on the cream cards; the pop-up message text is readable in the light theme.
- Lighthouse scores kept as a baseline in `docs/LIGHTHOUSE.md` (Performance 99-100, Accessibility 100, SEO 100).

### Faster
- The emblem drawings are shared instead of repeated in five language files (each language file is about a quarter smaller).
- Scripts and styles are minified, fonts load in the background, and the "Up next" box no longer makes the page jump while it loads.

### Behind the scenes
- **Weekly new-episode check** (GitHub Actions): opens an issue like "Episode 1157 aired, update the guide?". It only notifies, it never changes the guide.
- **ORDER.md is regenerated automatically** whenever the data changes, so it cannot go stale.
- **Pull requests are checked** automatically, and the **tests must pass before the site is published**: a broken build can never go live.
- Added `LICENSE` (MIT), `NOTICE.md`, `CONTRIBUTING.md` and this changelog.

## 1.1.0 - 2026-12-11

- Tab icon, link-preview picture and `hreflang` links for search engines.
- Version number, last-updated date and newest episode shown in the footer.
- *Suggest a correction* link on every page (opens a pre-filled GitHub issue).
- README with a how-to-use section and badges.
- Wano and Egghead episode ranges corrected. The studio is on a break after episode 1180; the footer says when new episodes are expected.

## 1.0.0 - 2026-12-10

- First published version: the first-watch order in **five languages** (English, Dutch, Filipino, French, Tamil), one page per saga, original artwork drawn in code, spoiler fog and opening-skip warnings.
- Egghead ends at episode 1155 and the **Elbaph** saga starts at 1156.
