# Lighthouse baseline

**Lighthouse** is a free checker built into Chrome. It opens a page and gives it a score from 0 to 100 in four areas: *Performance* (how fast it loads), *Accessibility* (can everyone use it, including with a screen reader), *Best practices* and *SEO* (can search engines understand it). Green is 90 or more.

This file keeps the scores of version **1.2.0** (measured 2026-12-12) so that after a future change you can check the guide did not get slower or harder to use. The same numbers are in `docs/lighthouse-baseline.json`.

## Baseline (version 1.2.0)

| Page | Performance | Accessibility | Best practices | SEO | Loads (first content / main content) |
|---|---|---|---|---|---|
| Home page, phone | 99 | 100 | 96 | 100 | 1.1 s / 1.7 s |
| A saga page (Wano), phone | 100 | 100 | 96 | 100 | 1.0 s / 1.8 s |
| Printable checklist, phone | 99 | 100 | 96 | 100 | 1.0 s / 1.6 s |
| Home page, computer | 100 | 100 | 96 | 100 | 0.3 s / 0.5 s |

Lowest values worth knowing: nothing jumps while a page loads (layout shift 0 to 0.005; anything under 0.1 is good), and the page is usable in about one second on a simulated mid-range phone with a slow connection.

### Why *Best practices* says 96 and not 100

The one thing it flags is a "browser error in the console": the page asking Google for the fonts and not getting an answer. That happened because the measuring computer I used could not reach Google. On the real site, with an internet connection, I expect 100, but I could not measure it, so the baseline keeps the honest number. **When you run it yourself on the live site, replace the baseline with your numbers** (see below).

### Known and accepted

- **"Avoid an excessive DOM size" (home page, 1,431 elements):** the home page draws all twelve saga pictures. Lighthouse starts to complain at about 800 elements. It costs nothing you can notice here (Performance is 99).
- **"Serve static assets with an efficient cache policy":** the files are cached for 10 minutes. That is a GitHub Pages setting; it cannot be changed from this repository.

## How I measured, and what that can and cannot tell you

The built site (`dist/`) was served from my own computer at the same web address as the live site, and Lighthouse 12.8.2 ran against it in a headless Chrome with its usual *simulated phone on a slow 4G connection* settings (and the *desktop* setting for the last row). I could not reach the live site or Google Fonts from there. So:

- Scores on the live site can differ by a few points (real network, real fonts, GitHub's servers). Treat these as a starting line, not a promise.
- Accessibility (100) and SEO (100) do not depend on the network, so you can rely on them.

## How to run it yourself (no tools to install)

**The easiest way, on the live site:**
1. Open <https://pagespeed.web.dev/> and paste the site address.
2. Press *Analyze*. After about half a minute you get *Mobile* and *Desktop* tabs with the four scores.

**Or in Chrome itself:** open the site, press **F12**, click the **Lighthouse** tab, tick all four boxes, choose *Mobile*, press *Analyze page load*.

Run it on three pages: the home page, one saga page (for example `wano.html`) and `print.html`.

## When to run it again

After a change that touches how pages look or load (new pictures, new fonts, a new feature). If a score drops by more than about 5 points compared with this file, something got heavier or harder to use. Look at the red items under the score; each has a plain explanation. After a satisfying result, update the table above and `docs/lighthouse-baseline.json` and add a line to `CHANGELOG.md`.

The automatic checks in this repository already cover the accessibility part for every page in all five languages (`tests/a11y.cjs`) and the colour contrast (`npm run check:contrast`), so a drop in those would stop a change before it is published.
