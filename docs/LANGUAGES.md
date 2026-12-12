# Languages

The site comes in **English, Nederlands (Dutch), Filipino, Français (French) and தமிழ் (Tamil)**.
Every page exists once per language. English sits at the top of `dist/`; the others sit in their own folder:

```
dist/index.html, dist/wano.html ...        English
dist/nl/index.html, dist/nl/wano.html ...  Dutch
dist/fil/...   dist/fr/...   dist/ta/...   Filipino, French, Tamil
```

On a **first visit** the site looks at the language set in the visitor's browser and opens the matching version if the guide speaks it (otherwise English). The globe button in the top bar switches language. It keeps you on the same page and at the same step, and the site remembers your choice: next time you open the English home page it takes you straight to your language. Choosing English again turns that off. A choice made with the globe button always wins over the browser's language.

## Where the words live

| What | Where |
|---|---|
| The list of languages (name, folder, font) | `data/languages.yml` |
| Buttons, labels, messages (about 210 short texts) | `data/lang/<code>.yml`, under `ui:` |
| Notes, spoiler notes and generic titles of the guide itself | the same file, under `steps:` |
| Opening warnings ("Major spoiler...") | the same file, under `openings:` |
| The English originals | `data/lang/en.yml` (buttons), `data/order.yml` and `data/openings.yml` (the guide) |

The codes are `nl`, `fil`, `fr`, `ta`. The English file is the model: every other file has the same keys.

### What stays in English on purpose

Official titles of movies, TV specials, OVAs and shorts ("Movie 10: Strong World") and saga names ("Alabasta") are not translated. Cover stories get a translated frame ("Histoire de couverture : Jango") around the English name. Everything else is translated.

## Fix a wrong word

1. Open the language file, for example `data/lang/fr.yml`.
2. Find the text (search for a few words of it) and change it. Keep three things exactly as they are:
   - `{something}` in curly brackets. The site fills these in (a number, a saga name). Do not translate what is inside the brackets.
   - `<b>` and `</b>` around the same words. They make text bold.
   - the key on the left of the colon (`where_title:`), and the quotation marks around the text.
3. Run `npm run build`. If a blank or tag is wrong, the build tells you which key and which file.
4. Open `dist/<code>/index.html` (or use the globe button) and look.

French: write normal spaces before `: ; ? ! %`. The build turns them into no-break spaces for you.

Words that are plural/singular come in pairs: `count_episodes_one` is for 1, `count_episodes_other` is for any other number. Tamil and Filipino use the same text for both.

## Add a new step or note

Add the English step to `data/order.yml` as usual. If it has `notes`, a `spoiler_note` or an `alt_placement` note, add the translation to each language file:

```yaml
steps:
  movie-16:
    notes: "..."        # translation of the notes
    spoiler_note: "..." # only if the English has one
```

Titles of movies and specials need nothing. A step that is missing a translation simply shows its English text, and `npm run validate` prints how complete each language is, for example `fr: 209/209 interface texts, 41/41 step texts, 5/5 opening notes`.

## Add a new language

1. Add a line to `data/languages.yml` (the order is the order of the menu):
   `- { code: de, native: "Deutsch", html: de, locale: de_DE }`
   (`locale` is the language-and-country pair that link previews expect; the check complains if it is missing.)
2. Copy `data/lang/en.yml` to `data/lang/de.yml` and translate it. You can do it in pieces; anything you leave out shows in English.
3. For a script the main fonts do not have (Tamil, Hindi, Thai, ...), add `fonts:` with a Google Fonts family, like the Tamil line in `languages.yml`.
4. `npm run build`, then `npm test`. (The browser language is matched by its first letters, so `de-AT` finds `de` by itself; Tagalog browsers `tl` get the Filipino version.)

Nothing else needs to change: the menu, the folders, the page data and the checks are all generated from the list.

## About the translations

The Dutch, Filipino, French and Tamil texts were written by an AI, not by native speakers. They are meant to be good, but have someone who speaks the language read them before you share the site widely, **especially the Tamil**. The files are plain text, so fixing a sentence takes a minute (see "Fix a wrong word").

Every page has a *Suggest a correction* link in the footer. A native speaker can use it to open a GitHub issue that already names the page and the language, and write what is wrong and what it should say. Or send them the file `data/lang/<code>.yml` (for example `ta.yml`) to read through.

Tamil uses its own font (Noto Serif Tamil from Google Fonts), which needs an internet connection like the other fonts. Without a connection your computer's own Tamil font is used instead.
