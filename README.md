# One Piece Watch Guide

A first-watch order for One Piece: every block of episodes, movie, special and cover story, **one page per saga**, in **five languages** (English, Dutch, Filipino, French, Tamil).
The whole guide lives in a few plain text files. A build script turns them into the website, and a few checks make sure nothing is broken.

## Try it (local)

```sh
npm install          # once: installs the YAML reader (and the test browser tool)
npm run build        # checks the data, then builds the site into dist/
```

Then open **`dist/index.html`** in your browser. No server needed. Progress, filters and your chosen language are saved in that browser (localStorage).

```sh
npx playwright install chromium   # once, only if you want to run the browser test
npm test                          # opens every page and clicks through the features
npm run check                     # build + test in one go
```

## What is where

```
data/
  order.yml        THE guide: every step in watch order (this is the file you edit most)
  sagas.yml        how episodes split into saga pages + each saga's colours and icon
  openings.yml     openings to skip, with episode ranges
  languages.yml    the list of languages for the site
  lang/            one file per language: buttons, labels, notes (en.yml is the model)
scripts/
  lib.js           shared code: reads the data, builds the list of steps
  i18n.js          languages: picks the right words for each page
  validate.js      checks the data (every episode watched once, skips paired, ...)
  art.js           ALL artwork, drawn in code (no image files)
  render.js        turns the steps into HTML pages
  build-site.js    writes dist/ (pages + assets), once per language
  build-readme.js  writes ORDER.md (plain-text version of the guide)
  check-dist.js    finds broken links / missing files in dist/
src/
  css/             the styles, numbered 01..05, each file split into numbered sections
  js/              the page scripts, numbered 01..07, same idea
tests/smoke.cjs    browser test (opens every page in every language and clicks through it)
docs/UPDATING.md   how to change things, step by step
docs/LANGUAGES.md  how the languages work, fixing a translation, adding a language
dist/              the built website (generated, safe to delete)
ORDER.md           generated checklist
```

## How a page gets made

```
data/*.yml  ->  lib.js builds the steps  ->  render.js writes the HTML  ->  dist/*.html
data/lang/*.yml  ->  i18n.js gives render.js the words  ->  the same pages in dist/nl/, dist/fr/ ...
src/css/*.css  -> joined into dist/assets/style.css
src/js/*.js    -> joined into dist/assets/app.js
```

The pages already contain all the content. The scripts only add the interactive parts: ticking steps, saving progress, filters, the drawer, the fog and "Where am I?".

## What it does

- **One page per saga**, with a painted banner and a route of steps. A little ship rests on your next step.
- **Spoiler fog:** islands you haven't reached stay hidden on the chart. "Reveal the whole chart" turns it off.
- **Spoiler warnings where they apply:** each opening to skip shows as a banner inside the episode block it affects, as a list at the top of the saga page, and in the **Warnings** drawer (top right) from every page.
- **Where am I?** Type the last episode you watched and it takes you to the right step.
- **Skips are linked both ways:** a skip card links to where you pick the episodes up again, and the rewatch card links back.
- **Five languages:** the globe button in the top bar switches language, keeps you on the same step, and remembers your choice. See `docs/LANGUAGES.md`.
- **Sound** (off by default): small synthesised blips, no audio files.

## Not included on purpose

- No update-by-issue-form workflow (can be added later).
- No hosted images or video. Cover stories are links.
- The artwork is original and generated in code. It uses no characters or logos.
- Official titles of movies, specials and shorts stay in English in every language.
- The Dutch, Filipino, French and Tamil texts were written by an AI and should be read over by native speakers (Tamil especially).

Unofficial fan guide. One Piece is &copy; Eiichiro Oda / Shueisha, Toei Animation.
