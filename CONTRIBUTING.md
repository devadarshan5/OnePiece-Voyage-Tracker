# Helping with the guide

## Fix a translation (two lines)

1. On GitHub open `data/lang/<code>.yml` (`nl`, `fil`, `fr` or `ta`), click the pencil, change the text and keep anything in `{curly brackets}` or `<b>…</b>` exactly as it is.
2. Press **Commit changes → Create a pull request**. The checks run by themselves and the owner reads it before it goes live.

(No GitHub account yet? Use *Suggest a correction* at the bottom of any page of the site. It opens a note that already names the page and language.)

## Report a mistake in the order

Use *Suggest a correction* on the page with the mistake, or open an issue and say which step and what is wrong. Episode numbers and a link to where you saw it help.

## Change something yourself

- Where things are and how to change them: `docs/UPDATING.md`. Languages: `docs/LANGUAGES.md`.
- Run everything on your own computer: `npm install`, then `npm run build`, then open `dist/index.html`. `npm test` clicks through every page in a real browser.
- Open a pull request. Three automatic checks must be green before it can be merged: the data checks and build, the browser tests (every page, offline use, screen-reader and keyboard checks), and the colour-contrast check. The details are under *The checks* in `docs/UPDATING.md`.

## Ground rules

- Keep the guide **spoiler-safe**: nothing in a title, note or warning may reveal a later saga unless it is behind the "show spoiler" button.
- No pictures, video or text taken from One Piece. See `NOTICE.md`.
- By contributing you agree your change is released under the MIT licence (`LICENSE`).
