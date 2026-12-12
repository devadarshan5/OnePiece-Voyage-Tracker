# Accessibility notes

What was done so that people who use a **screen reader** (a program that reads the page aloud), only the **keyboard**, a **controller**, or who need **big text, strong contrast or less motion** can use the guide, and how it is kept that way.

## What a screen-reader user hears

- A **"Skip to the guide"** link is the first thing on every page.
- Each page has one banner, one main area and one title (the saga name).
- **Spoiler fog:** a saga you haven't reached is announced as "Hidden to avoid spoilers until you reach it." and its real name is never put in the page text a screen reader reads. The big picture on a saga page is decoration and is skipped, so it cannot leak the name either.
- Every step checkbox is named after its step (its title, for example "Movie 2: Clockwork Island Adventure"), not just "checkbox".
- The ship marker, the progress line and the little meters are decoration and are skipped. The text "12 of 40 steps" next to them says the same in words.
- **The side menu** (Chart, Warnings, Settings) is a proper window: opening it moves the keyboard into it, Tab stays inside it, **Esc** closes it and puts you back where you were. The tabs inside it work with the arrow keys.
- Search and the other pop-up windows behave the same way, and the search results are announced as a list.
- The pop-up messages at the bottom (for example "Saved a file with 12 watched steps.") are announced politely.

## Keyboard and controller

Everything works without a mouse. Press **?** on any page for the list of shortcuts (search with **/**, next/previous step with **j** / **k**, tick with **x**, and more). An Xbox-style controller works too (D-pad to move, A to tick, B to go back). The shortcuts pause while a window is open or you are typing.

## Contrast and motion

- Text colours are checked against their backgrounds in both the dark and the light theme: `npm run check:contrast` (needs 4.5 to 1 for text and 3 to 1 for outlines, the "AA" level of the web accessibility rules, WCAG 2.1).
- **Reduce motion:** switch it on in Settings, or let your device's own setting do it. The page wipe, the bobbing ship, the drifting fog and grain, and other movement stop.

## How it is checked

| Check | What it does | Command |
|---|---|---|
| Automatic accessibility scan (axe) | scans the home, saga and print pages in all five languages, light and dark, the open side menu and pop-up windows, a phone-sized screen and the page with fog off | `node tests/a11y.cjs` (part of `npm test`) |
| Screen-reader and keyboard behaviour | things the scan cannot judge: focus going into and back out of windows, the fog never leaking names, named checkboxes | part of `tests/features.cjs` |
| Colour contrast | every text/background colour pair of both themes | `npm run check:contrast` |
| Lighthouse | an overall score per page | `docs/LIGHTHOUSE.md` |

## What has *not* been tested

An automatic scan can find roughly half of the possible problems. I could not run a real screen reader (NVDA, VoiceOver, TalkBack) in the build environment. If you or a friend use one, please try the guide for a few minutes and use *Suggest a correction* to tell us what sounds wrong. That feedback is worth more than any score.
