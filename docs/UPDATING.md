# Changing the guide

Everything is plain text. After any change run:

```sh
npm run build
```

If something is wrong, the build stops and tells you what and where. Then open `dist/index.html`.

## Add or move a step

Open `data/order.yml`. Steps run top to bottom. Add one where it belongs:

```yaml
- id: movie-16            # unique, lowercase, no spaces
  type: movie             # ova | movie | special | short | cover_story | light_novel | crossover | skip | rewatch | episodes
  title: "Movie 16: Something"
  after_episode: 1100     # optional: "watch episodes up to 1100 first, then this"
  notes: "Anything worth knowing."
```

You never write the episode blocks ("Episodes 9-18"). They are generated from the `after_episode` numbers.

Useful fields (the full list is at the top of `order.yml`):

| Field | What it does |
|---|---|
| `required: false` | marks it optional (doesn't count toward progress) |
| `link:` | external link, used by cover stories (opens in a new tab) |
| `spoiler: minor` / `major` + `spoiler_note:` | adds a spoiler tag and a hidden note |
| `group:` | puts the step in a collapsible block (see `out-of-continuity-break`) |
| `alt_placement:` | "you could also watch this after episode N" |

### Skipping episodes and coming back to them

A skip needs a rewatch, and they point at each other. The build fails if one side is missing.

```yaml
- id: skip-500
  type: skip
  title: "Skip episode 500"
  after_episode: 499
  skip_episodes: [500]
  watch_later_at: rewatch-500     # id of the rewatch step

# ...later in the file...
- id: rewatch-500
  type: rewatch
  title: "Watch episode 500"
  episodes: [500]
  rewatch_of: skip-500
```

## Change which saga a page covers

Open `data/sagas.yml` and edit `from` / `to`. Rules: the first saga starts at 1, each one starts the episode after the previous one ends, and the last ends at `present`. A step lands on the saga page that contains the last episode you've watched before it.

To add a whole new saga (for example when a new arc starts), add an entry at the bottom, set the previous last saga's `to` to a number, and pick a `motif` and `palette`. This is exactly how Elbaph was added: Egghead got `to: 1155` and Elbaph was added below it with `from: 1156` and `to: present`. The open-ended "Episodes 1156 – present" block moves to the new saga page on its own. Pick a `motif` from the list at the top of `sagas.yml` (a new motif needs a small drawing in `scripts/art.js` and its name in `MOTIFS` in `scripts/lib.js`).

## When new episodes come out

Three small edits, then `npm run build`:

1. `data/site.yml`: set `last_episode` to the newest released episode, set `data_updated` to today (`YYYY-MM-DD`), and set `airing` to `airing` or `break` (with `resume_year` when it is a break). The footer and the note on the newest saga's page change by themselves, in all five languages.
2. `package.json`: raise `"version"` a little (for example `1.1.0` to `1.1.1`). It is shown in the footer.
3. Nothing else is needed for the guide itself: the last block "Episodes 1156 – present" has no end number, so it already includes the new episodes.

When a new arc starts, also add a saga (see below). When the site's web address changes (for example a new repository name), change `url` and `repo` in `data/site.yml`; the link previews and language links for search engines follow.

## Corrections from visitors

Every page has a *Suggest a correction* link in the footer. It opens a new GitHub issue that already names the page and the language. Fix the text in `data/lang/<code>.yml` (see `docs/LANGUAGES.md`), push, and close the issue. If the *Issues* tab is off, turn it on under the repository's Settings, then General, then Features.

## Words and languages

The site speaks English, Dutch, Filipino, French and Tamil. When you add a step with `notes`, a `spoiler_note` or an `alt_placement` note, add the translation of those texts to the four files in `data/lang/` (a step missing from a language file just shows its English text). Titles of movies and specials stay in English. `npm run validate` prints how complete each language is. Everything about languages (fixing a word, adding a language) is in `docs/LANGUAGES.md`.

## Change the look

- **Colours of one saga's picture:** its `palette` in `data/sagas.yml`.
- **Site colours and fonts:** the `:root { ... }` block at the top of `src/css/01-base.css`.
- **The icons and pictures on the pages:** `scripts/art.js` (each drawing is a small function with comments).
- **The tab icon and the link-preview picture:** the finished files are in `src/static/`. To change them, edit the title or colours in `scripts/make-images.js` (or replace `src/static/source/favicon-original.jpg`) and run `npm run images`. The steps are at the top of that script; it is optional and not needed to build the site.
- **Behaviour:** `src/js/`. The files are numbered in the order they load.

## Openings to skip

`data/openings.yml`: `skip_from` and `skip_to` are inclusive episode numbers. The warning shows up automatically in the right episode block, on the saga page, and in the Warnings drawer.

## The checks

| Command | What it looks for |
|---|---|
| `npm run validate` | every episode watched exactly once, skips and rewatches paired, saga ranges without gaps, `site.yml` (address, date, last episode), bad field values, translation files (unknown keys, `{blanks}` or `<b>` tags that don't match English, translations of steps that no longer exist) |
| `npm run check:dist` | broken links, missing files, links to ids that don't exist, each step on exactly one page, the language menu on every page, all five languages, and on every page the tab icon, link-preview tags, canonical address, hreflang links and the correction link |
| `npm test` | opens every page of every language in a real browser, fails on JavaScript errors, clicks through the features and the language switch |

A `note:` line from `validate` is only a heads-up, not an error. The three Toriko crossover notes are expected.

## If something looks wrong

- **Page is blank or unstyled:** open the browser console (F12). Most problems show up there first.
- **My progress disappeared:** progress is stored per browser and per folder/address. Opening the site from a different place starts fresh.
- **Fonts look plain:** the fonts come from Google Fonts, so they need an internet connection. The site works without them (Tamil then uses your computer's own Tamil font).
- **The English home page opens in another language:** the site remembers the language you picked last. Choose English in the globe menu to switch that off.
- **"missing file" from check:dist:** run `npm run build` again. `dist/` is always rebuilt from scratch.
