# Contributing

Cross to the Mess is a tiny canvas game for Channel i's 404 pages, played by students and anyone who lands on a missing page.
This repo is part of MergeFest 2026 by IMG, IIT Roorkee.

## Setup

### Prerequisites

- Node 24 and npm
- Git

### Fork and clone

Fork the repo on GitHub, then:

```sh
git clone https://github.com/<your-username>/mergefest-js-game.git
cd mergefest-js-game
git remote add upstream https://github.com/IMGIITRoorkee/mergefest-js-game.git
npm ci
```

### Run it

```sh
npm run dev
```

Open http://localhost:8080 and play a few rounds so you know how the game feels.
If the page loads and the game runs, your setup works.

## Checks

```sh
npm test
npm run build
npm run size
```

CI runs the same ones on your pull request.

### Browser and canvas screenshot tests

Install the browsers from the lockfile after `npm ci`, then run the Playwright suite across Chromium, Firefox and WebKit (Safari's engine):

```sh
npx playwright install chromium --only-shell firefox webkit
npm run test:visual
```

To run the tests in just one browser, pass `--project`:

```sh
npx playwright test --config test/visual/playwright.config.js --project=chromium
npx playwright test --config test/visual/playwright.config.js --project=firefox
npx playwright test --config test/visual/playwright.config.js --project=webkit
```

On Linux, pass `--with-deps` (`npx playwright install --with-deps chromium --only-shell firefox webkit`) if the browsers need system libraries.
Canvas screenshot comparisons (`scenes.spec.js`) run only in Chromium against `test/visual/baselines/`; the behaviour specs (`built`, `calendar`, `crossing`, `demo`, `language`, `motion`, `practice`, `theme`) run in all three engines.
The tests render fixed game states with local Lato fonts and compare the canvas against PNGs in `test/visual/baselines/`.
The CI screenshots use pinned Chromium on Windows. The commands also run on macOS and Linux.

If you intentionally change how a scene looks, run `npm run snapshots:update`, review the PNG changes, and commit the intended ones. Check that the comparisons pass on the Windows CI job before accepting baselines generated on another operating system.
Failure details are in `test/visual/results/` locally and in the **canvas-screenshot-differences** artifact on the Actions run. Compare the expected, actual, and diff images before deciding whether to update a baseline.

## Picking an issue

- Issues are labelled by difficulty: [easy](https://github.com/IMGIITRoorkee/mergefest-js-game/labels/easy), [medium](https://github.com/IMGIITRoorkee/mergefest-js-game/labels/medium) and [hard](https://github.com/IMGIITRoorkee/mergefest-js-game/labels/hard).
- Claim an issue by commenting on it, and wait to be assigned before you start. Don't start work on an issue someone else holds.
- Follow the MergeFest rules at https://mergefest.channeli.in.
- Branch from an up-to-date `main`.

## Pull requests

- Keep one issue per pull request, from a branch in your fork.
- Put `Closes #123` in the description. CI fails without it.
- Write the title as one short line in the imperative: "Add a dog pack lane", not "added dogs". Leave out issue numbers and prefixes like "feat:".
- Open it as a draft if it isn't finished.
- Add or update tests if behaviour changes.
- For anything you can see, attach a screenshot or a short screen recording, on a phone-sized screen if it affects touch.
- Fill in every section of the pull request template: a **Summary** that shows the change as a diff, tree or diagram, **Evidence** as a before and after, and the **Merge Danger** (can a revert undo it, and what could break).

## Review

Every pull request needs two things before it can be merged:

- **CI passes.** The `CI passed` and `Linked issue` checks must be green.
- **A maintainer approves it.** Maintainers are listed in [`.github/CODEOWNERS`](.github/CODEOWNERS) and are asked to review automatically, along with this repo's reviewers, when you open the pull request or mark it ready.

Reviewers may ask for changes. Push new commits to the same branch instead of opening a new pull request, reply to every comment, and resolve a conversation only once you've dealt with it. A new push dismisses earlier approvals, so ask for a re-review when you're done. Maintainers squash-merge, so your pull request title becomes the commit message.

## Ground rules

- **Keep it small.** The game sits on 404 pages and has to load instantly. Don't add libraries, and keep the build under 35 KB gzipped (`npm run size` checks this).
- **Original art only.** Draw sprites in code, like the ones in `src/sprites/`, or use art you made yourself. Nothing copied from other games, and no official IITR logos or emblems. Landmarks should look like the real building; check a photo.
- **Rules stay testable.** Code in `src/game/` must not touch the DOM or the canvas. If you change how the game plays, add or update a test in `test/`.
- **Phones count.** Check your change on a narrow screen with touch, not only with a keyboard.

### Where things go

| You want to... | Look at |
| --- | --- |
| Add a bhawan or a menu item | `src/data/` (a dish lists the parts on its plate, see `src/data/menus.js`) |
| Add a funny message, or change what the game says | `src/i18n/en.js`, and the same line in every other language there |
| Add a language | See [Adding a language](#adding-a-language) |
| Add a new part for plates, like a dosa | `PARTS` in `src/sprites/meal.js` |
| Change the route or move a landmark | `src/data/route.js` |
| Add a campus landmark | `src/data/places.js`, its name and bump lines in `src/i18n/en.js`, a drawing in `src/sprites/places.js`, and a spot in `src/data/route.js` |
| Add something new that moves | `src/game/kinds.js`, its hit lines in `src/i18n/en.js`, a sprite in `src/sprites/`, and `src/sprites/index.js` |
| Change how hard a day is | `dayDifficulty` in `src/game/config.js` |
| Change how lanes are built | `src/game/level.js` |
| Change scoring, lives, the canteen bill, or when the mess and canteen shut | `CLOSES_IN`, `DINNER` and `CANTEEN` in `src/game/config.js`, and `src/game/game.js` |
| Change the stopwatch, lives and score, or how messages are shown | `src/ui/view.js` |
| Change the dinner scene at the mess | `src/sprites/meal.js` |
| Add or change a snack | `SNACKS` in `src/game/config.js`, `eatSnack` in `src/game/game.js`, and its drawing in `src/sprites/effects.js` |
| Change hit, hop, sparkle or text effects | `src/sprites/effects.js` |

### Adding a language

1. Copy `src/i18n/hi.js` to `src/i18n/<code>.js` and write the messages. Keep the names, the `{blanks}` and the number of lines in each list; line 3 of a list is the same joke in every language. Names of bhawans and buildings, MGCL and digits stay as they are.
2. Copy `src/lang/hi.js` to `src/lang/<code>.js` and change the code and the import.
3. Add it to `LANGS` in `src/index.js`, and to the `dev` script in `package.json`. `npm run build` finds it by itself.
4. Add it to the languages in `test/i18n.test.js`, which fails if a message, a blank or a line is missing.

Write jokes that are funny in that language instead of translating word for word, and have two people who speak it well read them. If verbs change with a person's gender, don't make the player the subject: "साइकिल ने टक्कर मार दी", not "तुम गिर गए". Pick one way to address the player and keep to it; in Hindi it's तुम, never आप.

## Reporting bugs and security issues

When you report a bug, say what you did, what you expected and what happened, plus your browser and device.
If it happens on one particular campus, load it again with a fixed `seed` (see the README) and include that seed.

Don't open a public issue for a security problem, such as a way to leak data or run code you shouldn't. Message a maintainer from [`.github/CODEOWNERS`](.github/CODEOWNERS) privately instead.

## AI tools

You can use AI tools, but say which ones in the pull request, and be ready to explain every line of your code.
