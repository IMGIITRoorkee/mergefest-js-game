# Cross to the Mess

**Play it: https://imgiitroorkee.github.io/mergefest-js-game/**

A tiny campus game for Channel i's 404 page. You're lost on campus and the mess shuts 15 seconds after you start (10 seconds from day 3); the board counts it down ("Mess closes in 12s"). Walk the real way from the LHC to your bhawan mess: past the APJ and Gargi blocks, MGCL, the main road, the Main Building (James Thomason Building) and LBS ground. Don't get run over by a cycle, an e-rickshaw, the campus e-buggy or a prof on a scooter, don't walk into the joggers at LBS, don't wake the dogs, and don't lose your ID card to a monkey.

![Gameplay clip showing a student running from LHC across campus roads and tracks to Rajendra Mess and eating Pav Bhaji at the dinner table](docs/gameplay.webp)


## How to play

On a phone, tap the board or swipe sideways to start. Until then you can scroll past it. Pause the game to scroll again during a run.

| | Keyboard | Phone or mouse |
| --- | --- | --- |
| Step forward | `↑` or `W` | Tap the board, or swipe up |
| Step back or sideways | `↓` `←` `→` or `S` `A` `D` | Swipe that way |
| Keep walking | Hold any of those keys | Keep your finger or mouse button down on the board to walk forward |
| Pause | `P` or `Esc` | Tap the pause button at the top of the board, or switch to another tab |

Holding walks one step every 0.2 seconds, the same on every computer and whatever your key repeat settings are, so a long walk doesn't need a press for every step. A short press is still exactly one step, and tapping quickly is faster than holding. With two keys held the newest one wins, and when you let go of it you walk the other way again. Walking stops when you let go, when you are hit, when the day ends, when the game is paused and when the window loses focus. After any of those, let go of the key before holding it again. Holding against a tree or a building doesn't repeat the bump. Held steps count towards a rush the same as tapped ones.

You have three lives. Getting hit costs one, and the run ends when you're out of them.

- Make it before the mess shuts and you eat in the mess, with bonus points for every second to spare. Too late and the mess door says CLOSED, so you eat Maggi at the canteen next door and pay for it: 40 points, plus 4 for every second since the mess shut, but never more than you have. Either way, the next day starts.
- The canteen shuts 20 seconds after the mess. Miss that too and you go to bed hungry: you lose a life and the next day starts.
- Reach the mess and your student sits down at a table outside the door and eats a thali of that night's menu, right on the board (a campus dog comes to watch), before the next day starts.
- Pick up snacks on the way: a samosa for points, chai to keep the mess open a few seconds longer, and now and then a spare life.
- Keep stepping forward without stopping to build a rush: double points after four quick steps, triple after eight. While it lasts, a badge beside the student shows the multiplier, the steps to the next one and the time left before it runs out.
- Every day is a different bhawan's mess, and the traffic gets 5% faster.
- After the dinner of every third day there's an extra run to breakfast at the same mess, before the next day starts: in daylight, straight after the 9 am class, with only cycles and e-rickshaws on the roads. The clock, points and lives work as they do at dinner.

## What it's made of

- The map is a long, wide stretch of campus and the camera follows you up it. The route itself is in `src/data/route.js`.
- Looks like Channel i: Lato, Semantic UI greys, and the visitor's own Channel i theme colour.
- Plain JavaScript and canvas, no libraries. The main game bundle includes English and has a gzipped size budget of 35 KB. Practice mode, game-over run history, the optional demo, campus calendar content, additional scene visuals and additional languages are loaded separately when needed. Run `npm run build` followed by `npm run size` to check the current bundle sizes against their budgets.
- Everything is drawn in code. There are no image or sound files.

## Play it locally

You need Node.js 24 and npm.

```sh
git clone https://github.com/IMGIITRoorkee/mergefest-js-game.git
cd mergefest-js-game
npm install
npm run dev
```

Then open http://localhost:8080. The page rebuilds the game every time you reload.

## Put it on a 404 page

Build it once:

```sh
npm run build
```

Copy the contents of `dist/` together, including `demo.js`, `scenes.js`, `runs.js`, `practice.js`, `calendar.js` and the `lang/` folder, and add two lines to the 404 page:

```html
<cross-to-the-mess></cross-to-the-mess>
<script src="/cross-to-the-mess.js"></script>
```

After a second on screen, the game loads `demo.js` to show a translucent student crossing
the campus once. Tap the board or focus it and press an arrow key to take over from the
start. The walk skips visitors who prefer reduced motion and stops if the board leaves view.
The game downloads `practice.js` only when someone activates **Practice with a screen reader**.
It downloads `calendar.js` only on a special campus date, keeping the ordinary 404 bundle small.
`scenes.js` has the table and plate at dinner and the look of rain, fog, power cuts, storms and Thomso.
The game downloads it on the first move, when practice starts, or with `calendar.js` on a winter date.
If it's late or blocked, the run carries on with the same rules, drawn plainer.
Serve all the modules as JavaScript next to the game. When hosting on another origin, allow cross-origin
module requests. Deploy all files from the same build because they share minified property names.

At game over, `runs.js` shows the five highest scores on this device and handles copying daily results.
Each entry includes the day reached and finish date in India. Newer runs win ties. The previous
best stays separate because it has no recorded day or date. If storage is blocked, the list lasts
until the page closes or reloads.

Tab to the practice button and press Enter. Arrows move and Space waits one turn (0.2 seconds).
Shift + Arrow checks a direction. I gives status, R repeats, H lists keys and Q returns to the
practice button. Tab leaves the board. The clock stops between turns and the best score stays unchanged.

If your site uses a Content Security Policy, allow the game script to load from your site.
Language files load as ordinary scripts from `lang/`, next to the game script. If you serve
the game from another domain, that domain has to be in `script-src`.
With the same-origin setup above, `default-src 'self'` is enough in browsers that support
constructed stylesheets (`CSSStyleSheet.replaceSync()` and `ShadowRoot.adoptedStyleSheets`).
The game needs no `'unsafe-inline'` exception in those browsers. Older browsers fall back
to a `<style>` element, which only works if the policy allows inline styles.

Keep a normal "Back to home" link on the page too; not everyone who lands there wants to play. `index.html` in this repo is a complete example 404 page.

The element takes five optional attributes:

- `seed`: the same seed always builds the same campus, which helps when you report or fix a bug.
- `demo="off"` skips the walk and its download.
- `daily`: everyone gets the same campus until midnight in India (Asia/Kolkata). A positive finite `seed` takes priority. Leave both out for a random campus.
- `date`: pin the campus calendar to an ISO date (`YYYY-MM-DD` in India). With a fixed seed, this reproduces a special night. Without a pinned date, explicit seeds retain their original behavior.
- `theme`: one of Channel i's theme names (`violet`, `blue`, `teal`, `red`, ...). Leave it out and the game uses the theme the visitor picked in Channel i settings, or violet.
- `lang`: `en` or `hi`, to fix the language. Leave it out and visitors get a हिं / EN button.

```html
<cross-to-the-mess seed="42" theme="blue"></cross-to-the-mess>
<cross-to-the-mess daily></cross-to-the-mess>
```

On the example page or a PR preview, follow **Daily Challenge** or append `?daily` to the URL. When embedding the game, set `daily` before loading the script.

### Campus nights

Diwali has diyas and faster awake dogs, endsem has study groups on the MGCL path, and winter break has fog and fewer joggers on about half of the dinners, selected by the seed and day. The remaining winter-break dinners use the ordinary night selection. Random and daily campuses use the date in India at the start of a run. The date stays fixed until Run again, including across midnight and breakfast runs. Breakfast stays clear. The game-over card shows the date for a calendar run alongside its campus seed. To replay, use `?seed=42&date=2026-11-08`, `?seed=42&date=2026-11-13` or `?seed=42&date=2026-12-05` on the example page (or pass both attributes to the element).

Calendar data is in `src/data/calendar.js`. The date ranges include both endpoints and cover the exam period even on rest days. Each year, update the table and its boundary tests using the [IITR holiday list](https://www.iitr.ac.in/Institute/List%20Of%20Holidays.html) and [non-MBA academic calendars](https://www.iitr.ac.in/Academics/Academic%20Calendar.html). Current entries use the 2026 holiday list, Spring 2025–26, Autumn 2026–27 and Spring 2026–27 calendars. Unpublished dates fall back to the original random events.

Try as many times as you like. A run keeps its original date even past midnight. **Run again** checks the date in India for the next attempt. On game over, **Copy result** shares the score and completed crossings as plain text. If the browser blocks clipboard access, select the result and copy it manually. Custom seeds disable daily sharing.

The game fills the width you give it. Set its board height with the `--board-height` CSS variable; the example page uses 70% of the screen width and most of its height:

```css
cross-to-the-mess { width: 70vw; --board-height: calc(100svh - 330px); }
```

### Language

The game can be played in English and Hindi. It uses, in this order: the `lang` attribute, what the visitor last chose with the button, the browser's language, and English. The button works in the middle of a run. All games on one page share a language. If a language file can't be loaded, the game stays in English.

## How the code is laid out

```
src/
  index.js        the <cross-to-the-mess> element: wires everything together
  render.js       draws the board from the game state each frame
  best.js         stores the best score and keeps it consistent across browser tabs
  runs.js         records and displays the five best runs, handles daily result copying
  calendar.js     adjusts gameplay and decorations for date-specific campus events
  demo.js         runs the automatic gameplay demonstration using a ghost player
  practice.js     manages keyboard-controlled practice mode with screen reader guidance
  scenes.js       draws dinner scenes and special night visuals on demand
  audio/
    cue.js        selects sound cues and limits how often they play
    synth.js      generates and plays sounds using Web Audio
  engine/
    canvas.js     adjusts canvas resolution to keep the board sharp
    input.js      handles keyboard, touch, mouse and on-screen controls
    loop.js       fixed-timestep game loop and frame rendering
    rng.js        seeded random numbers for reproducible levels
  game/
    config.js     board size, lives, timings and how each day gets harder
    cricket.js    cricket match movement, ball shots and warnings
    daily.js      daily challenge dates, seeds and run options
    game.js       the rules: moving, getting hit, the stopwatch, closing time, scoring
    ghost.js      plans safe crossings for the automatic demo player
    kinds.js      everything that moves: speed, length, which lane, first day
    level.js      builds each day's lanes and moves things along them
    practice.js   turn-based movement, obstacle inspection and danger prediction
    traffic.js    vehicle spacing, speed changes and traffic warnings
  sprites/        one file per thing on the board, drawn in code;
                  places.js has the landmarks and LBS ground
  data/
    bhawans.js    ordered list of bhawan messes
    calendar.js   date ranges for special campus events
    menus.js      breakfast, dinner and canteen menus with food drawing details
    nights.js     night events, probabilities and availability
    places.js     campus landmarks and their dimensions
    route.js      campus route, lane types and landmark locations
  i18n/
    en.js         everything the game says in English, by message name
    hi.js         the same in Hindi
    t.js          puts a message together: picks the line and fills in the blanks
  lang/           one small file per language other than English, built into dist/lang/
  ui/
    announcer.js  manages screen reader announcements, timing and priority
    arrival.js    prepares arrival announcements for the mess and canteen
    result.js     formats daily challenge results for sharing
    theme.js      Channel i theme colours
    view.js       stopwatch, lives and score on the board, messages, pause and game-over cards
test/             tests for the rules and the level builder
```

The rules in `src/game/` never touch the page, so they can be tested with plain Node. They don't contain any sentences either: they send a message's name and its values, like `{ id: 'back', place: 'lhc' }`, and `src/i18n/` has the words.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Serves the example page at http://localhost:8080 and rebuilds on reload |
| `npm test` | Runs the tests |
| `npm run build` | Builds the minified game into `dist/` |
| `npm run size` | Fails if the main game or demo exceeds 35 KB gzipped, the scenes bundle exceeds 8 KB gzipped, or the calendar or any language file exceeds 6 KB |

## Contributing

This repo is part of [MergeFest '26](https://mergefest.channeli.in), run by IMG, IIT Roorkee. Read [CONTRIBUTING.md](CONTRIBUTING.md), then pick something from the [open issues](https://github.com/IMGIITRoorkee/mergefest-js-game/issues).

## Licence

MIT. See [LICENSE](LICENSE).
