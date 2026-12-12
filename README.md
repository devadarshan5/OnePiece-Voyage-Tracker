# One Piece Watch Guide

**Live site: https://devadarshan5.github.io/OnePiece-Voyage-Tracker/**

[![Publish the site](https://github.com/devadarshan5/OnePiece-Voyage-Tracker/actions/workflows/pages.yml/badge.svg)](https://github.com/devadarshan5/OnePiece-Voyage-Tracker/actions/workflows/pages.yml) [![MIT licence](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

A first-watch order for One Piece: every block of episodes, movie, special and cover story, **one page per saga**, in **five languages** (English, Dutch, Filipino, French, Tamil).
The whole guide lives in a few plain text files. A build script turns them into the website, and a few checks make sure nothing is broken.

## How to use the site

1. **Open the live site.** It opens in your browser's language if the guide speaks it; the globe button in the top right corner changes it.
2. **Brand new to One Piece?** Press *Start the voyage* and follow the pages in order, one saga at a time.
3. **Already watching?** On the home page, type the last episode you watched under *Where am I?*. It takes you to the right step.
4. **Tick the boxes** as you go. Your progress is saved in your own browser (no account, nothing is sent anywhere). Every saga page also shows an **Up next** box with your next three steps.
5. **Watch for the red warnings.** Some openings show things that haven't happened yet. The guide tells you which episodes to skip the opening on.
6. **Islands you haven't reached stay hidden** on the chart so nothing gets spoiled. *Reveal the whole chart* (or the fog switch in **Settings**) turns that off.
7. **Looking for something?** The magnifier (or the **/** key) searches every step: try "Strong World" or "episode 800".
8. **New phone or laptop?** Open **Settings → Your progress** to save your progress as a small file and load it on the other device, or copy a *Share my progress link*. Anyone who opens the link gets your ticks (nothing else).
9. **Prefer paper?** *Printable checklist* in the footer.
10. **Light or dark, less motion, offline:** all in **Settings**. Once you have visited the guide it also opens without a connection.
11. **Keyboard and controller:** press **?** on any page to see the shortcuts. An Xbox-style controller works too.
12. **Spotted a mistake or a clumsy translation?** Use *Suggest a correction* at the bottom of any page. It opens a ready-to-fill note on GitHub (you need a free GitHub account to send it).

The newest episode the guide covers, and when it was last checked, are shown in the footer of every page.

## Try it (local)

```sh
npm install          # once: installs the YAML reader (and the test browser tool)
npm run build        # checks the data, then builds the site into dist/
```

Then open **`dist/index.html`** in your browser. No server needed. Progress, filters and your chosen language are saved in that browser (localStorage).

```sh
npx playwright install chromium   # once, only if you want to run the browser tests
npm test                          # every page, the new features, offline use, accessibility, the weekly check, colour contrast
npm run check                     # build + test in one go
```

## What is where

```
data/
  order.yml        THE guide: every step in watch order (this is the file you edit most)
  sagas.yml        how episodes split into saga pages + each saga's colours and icon
  openings.yml     openings to skip, with episode ranges
  languages.yml    the list of languages for the site
  site.yml         the site's web address, the newest episode, "airing or on a break", last-updated date
  lang/            one file per language: buttons, labels, notes (en.yml is the model)
scripts/
  lib.js           shared code: reads the data, builds the list of steps
  i18n.js          languages: picks the right words for each page
  validate.js      checks the data (every episode watched once, skips paired, ...)
  art.js           ALL artwork, drawn in code (no image files)
  render.js        turns the steps into HTML pages
  build-site.js    writes dist/ (pages + assets), once per language
  render-extra.js  the printable checklist, the 404 page and the offline helper (sw.js)
  build-readme.js  writes ORDER.md (plain-text version of the guide)
  check-new-episodes.js  the weekly "has a new episode aired?" check
  check-contrast.js      is every text colour easy to read? (both themes)
  make-images.js   optional: remakes the tab icon and the link-preview picture in src/static/
  check-dist.js    finds broken links / missing files in dist/
src/
  css/             the styles, numbered 01..08, each file split into numbered sections
  js/              the page scripts, numbered 01..14, same idea
  sw.js            the template of the offline helper
  static/          finished pictures copied into the site: tab icon (favicon-32, icon-192, apple-touch-icon) and og.jpg (link preview)
tests/             browser tests: smoke (every page), features, offline, accessibility; plus the weekly-check tests
.github/workflows/ the automatic jobs: checks on every change, publishing, the weekly episode check, ORDER.md upkeep
docs/UPDATING.md   how to change things, step by step
docs/LANGUAGES.md  how the languages work, fixing a translation, adding a language
docs/ACCESSIBILITY.md  what was done for screen readers, keyboard and contrast, and how it is checked
docs/LIGHTHOUSE.md     speed / accessibility / SEO scores kept as a baseline, and how to measure again
CHANGELOG.md       what changed in each version
CONTRIBUTING.md    how to help (fixing a translation takes two lines)
LICENSE, NOTICE.md the MIT licence for the code, and what belongs to One Piece's owners
dist/              the built website (generated, safe to delete)
ORDER.md           generated checklist
```

## How a page gets made

```
data/*.yml  ->  lib.js builds the steps  ->  render.js writes the HTML  ->  dist/*.html
data/lang/*.yml  ->  i18n.js gives render.js the words  ->  the same pages in dist/nl/, dist/fr/ ...
src/css/*.css  -> joined (and minified) into dist/assets/style.css
src/js/*.js    -> joined (and minified) into dist/assets/app.js
```

The pages already contain all the content. The scripts only add the interactive parts: ticking steps, saving progress, filters, the side menu, search, the fog and "Where am I?".

## What it does

- **One page per saga**, with a painted banner and a route of steps. A little ship rests on your next step.
- **Spoiler fog:** islands you haven't reached stay hidden on the chart. "Reveal the whole chart" turns it off.
- **Spoiler warnings where they apply:** each opening to skip shows as a banner inside the episode block it affects, as a list at the top of the saga page, and in the **Warnings** drawer (top right) from every page.
- **Where am I?** Type the last episode you watched and it takes you to the right step.
- **Skips are linked both ways:** a skip card links to where you pick the episodes up again, and the rewatch card links back.
- **Five languages:** the first visit opens in your browser's language; the globe button in the top bar switches, keeps you on the same step, and remembers your choice. See `docs/LANGUAGES.md`.
- **Your progress travels:** save it as a file, load it elsewhere, or share a link that restores it.
- **Search, keyboard shortcuts and controller support**, a **dark and a light theme**, a **printable checklist**, **offline use** and a **Settings** tab for all of it.
- **Accessible:** screen-reader labels, keyboard-only use, checked colour contrast and full *reduce motion* support. See `docs/ACCESSIBILITY.md`.
- **Sound** (off by default): small synthesised blips, no audio files.

## Looked after by itself

- Every change to the guide is **checked automatically** before the site is updated; a broken build never goes live.
- **Once a week** a job checks whether a new episode has aired and, if so, opens an issue ("Episode 1157 aired, update the guide?"). It only tells you; it never changes anything.
- `ORDER.md` is **regenerated automatically** whenever the data changes.

## Not included on purpose

- No update-by-issue-form workflow (can be added later). The weekly episode check only notifies.
- No hosted images or video. Cover stories are links.
- The artwork on the pages is original and generated in code. The one exception is the small tab icon (the Straw Hat Jolly Roger), which the site's owner supplied; it belongs to its rights holders, see the copyright line below.
- Official titles of movies, specials and shorts stay in English in every language.
- The Dutch, Filipino, French and Tamil texts were written by an AI and should be read over by native speakers (Tamil especially).

Code, data and original artwork: MIT licence (`LICENSE`). Unofficial fan guide: One Piece is &copy; Eiichiro Oda / Shueisha, Toei Animation, and nothing here gives you rights to it (`NOTICE.md`).
