# Handover
**Status (2026-12-25):** 54 levels in eight chapters, all on `main`, online at https://knoxdaviber.github.io/one-button-platformer/ (GitHub Pages serves `main`: a push is a release). All 57 tests pass. The user has started playing; chapters 3 to 6 are new and unplayed by a person.

## Built
- Sew first (limited thread, ends snap to pegs and cloth, undo), then the button rolls by itself with one button. Three star sequins per level.
- **1 The sewing table** (8): a press jumps. **2 The barn** (8): thread drawn down from a peg hangs; grab, swing, a press snips.
- **3 The music room** (8): on thread, holding draws it down like a bowstring and letting go flings you at a right angle to it. A longer thread, drawn near its middle and held longer, throws harder. A tap still hops a little. On cloth a press does nothing.
- **4 The attic** (6): jump + pull (`jump: true`): a press jumps on cloth, draws the thread on thread; wall jumps work.
- **5 The garden** (6): swing + pull: pegs in pull levels, no jumping.
- **6 The coat pocket** (6, jumping): pockets (`1`-`4`, each number twice: in one, out of the other, moving the same way) and zippers (`z` cloth is solid until the run touches a pull `p`; one group per level).
- **7 The quilt** (6, jumping; the last two add pockets and a zipper): spools (`@`). Reaching one stops the run; you sew the next stretch with `spools[i]` thread (in the order reached), earlier thread is locked, and a death starts from the spool. `stages` says how many sample lines belong to each stretch; the test checks each against its own thread. The bot sews all stretches from the start and goes straight on at a spool, so a level must keep later thread out of reach before its spool.
- **8 The wardrobe** (6): jump, swing and pull together; the first level adds a zipper door, the last ("Home again") a spool, and it ends at the coat.
- **Made dailies** (`src/generate.js`): a level per day from the date's seed, built from pieces that each carry a way to sew them (gaps, pins, walls, steps, pegs over pits, high banks to pull up to). Kept only if the bot finishes it with that sewing, it can't be done without thread or pressing, 5 of 6 shaky sewings work and presses aren't too exact; stars go on the winning run. Kinds rotate: jump, swing, pull, mixed. Runs in a worker (`src/daily-worker.js`), about 1 to 2.5 s, kept for the day in the save. Falls back to a flipped known level. Counts only with all three stars; streak saved.
- **Title screen:** drawn in code (`makeTitle`/`drawTitle` in `src/render.js`): a felt name label hung on two threads, a meadow, the button rolling and hopping along a path a needle sews. One big Play; a tap anywhere or Space also plays. A new player sees only Play and Mute; after the first win the corners get Levels and Daily, and Play becomes Continue with the next unfinished level named under it. Levels are their own screen (`menu` mode), with a back arrow to the title; Home in a level goes there.
- **Feel:** the hero is the gold four-hole button with a face: ring and holes in a quiet gold just off the button's (the holes turn as it rolls), the face drawn twice, first as a thin soft cream edge (the user found a thick one too much), so it pops (the user chose this over yarn-outlined and two-hole versions, and over blurring the button); it (looks where it rolls, blinks, strains while pulling, scared when falling far, smiles at stars and the goal) and a shadow on what is below. Screen shake on hard landings, bounces, pulls and deaths (off with reduced motion); a short freeze on stars and deaths; dust while rolling; stretch in the air; it pops back in after a death while a scared copy tumbles away (`RESPAWN` now 0.6 s); stitched rings for stars, snips, pulls and coming back; the goal is a sewing basket of buttons (`drawButtonhole`; the user preferred it to a pincushion with a flag); the button hops in behind the rim before the card (0.85 s). Phones buzz on deaths and hard landings.
- **Speed:** what only moves with the camera (sky, level, side walls, the hem) is kept in two canvases and copied while the camera is still; while it moves it is drawn straight to the screen. The sky is painted soft once, then grown to full size once, so drawing it is a copy. The title bakes its sky, bank and label. Labels only touch the page when their text changes. Headless Firefox (software drawing) went from 18 to about 6 ms a frame in a level at 1920x1080, and from 39 to about 8 on the title. Opening a level takes about 0.1 s there.
- **Death hints** (`deathHint` in `src/main.js`): every death says what went wrong, from how the button left the ground (rolled off a thread end or an edge, a short or full jump, a wall jump, a bounce, a pull and how deep, a snip and which way) and what killed it (pin or fall). No thread sewn yet, or no thread hung from pegs, says so first. The same hint twice in a row brings the Sew tip; back and forth six times says Stuck.
- **Sewing:** a stitch stops at the first cloth in its way; the spool counts the thread a line takes once sewn; drawing uses where the camera is heading.
- **Music:** a tune per chapter in `src/sound.js`, written as note strings; a fanfare and felt confetti when a chapter ends. Mute covers all.
- **Rules on show:** the first level of each chapter opens a card (`INTROS` in `src/levels.js`) with what is new and what a press does there; a label in the top bar always says it ("Press: jump · pull on thread"); pressing on cloth where that does nothing says so once per level.
- **Tips once ever** (saved in `told`): Sew button after the first death, wall jumps on first wall touch, pulling on first draw, the mixed controls on first chapter 4 level.
- `src/physics.js` rules, `src/thread.js` sewing, `src/solver.js` the bot (game and tests), `src/render.js` drawing, `src/main.js` screens and input, `src/config.js` all feel numbers.
- **Art judge:** `docs/art-judge.md` (the rubric) and `tools/shots.mjs` (about 36 screenshots of every screen that matters, from headless Firefox; output folder is git-ignored).
- `test/check-level.js 19 20` checks single levels the way `npm test` does.

- **Phones:** a magnifier shows the spot under the finger; a finger's thread snaps from further away (`THREAD.touch`); the first level opened fills the screen and turns it sideways (an iPhone gets a tip instead, and `manifest.webmanifest` for the home screen); Back goes to the levels; the notch counts in `room()`; Home and Mute hide while rolling on a phone on its side; canvas at most 2x sharp.

## Checked
- `npm test`: every level finishable by the bot with its sample, all stars in one run, impossible without thread or without pressing, 6 of 6 shaky sewings, possible as a flipped daily, presses not too exact. Made dailies are the same twice for a day and differ by day.
- Headless Firefox at 1280x800: no console errors; sewing through cloth stops at its edge; first-death tip; music and fanfare start; the celebration draws; pulling draws the thread down and flings; the made daily opens; chapters 4 to 6 open.

- Death hints for no thread (levels 1, 10, 18, 25), a full win of level 1 with the buttonhole moment and the card after it.
- Chapters 7 and 8: every level passes the level test; in the browser a spool stop (thread refilled, earlier thread locked, Go goes on), a finish after a spool, and a zipper opening.
- Title at 1280x720, 780x360 and 390x780; new and returning player; Levels and back; Continue opens the next level; a tap on the scene plays.
- Phone sizes 740x320, 640x290 and 390x664 in a desktop browser with made-up touches and a made-up notch.

## Not checked
- A real phone or tablet (full screen, turning, sound after a call, frame rate), Safari, how the music sounds, whether it is fun, whether the new chapters are too hard or too easy.
- Chapters 4 to 6 use the default hills backdrop with new colours; no scenery of their own yet.
- Made dailies use `Math.sin`/`cos` (swings): browsers could, rarely, disagree on a level's fairness and so pick different seeds for the same day.
- Sewing needs a pointer; there is no keyboard way to draw.

## Next
See `docs/queue.md`. First: the user plays, especially pulling and chapters 4 to 6.

## Open decisions
- Six older levels break the 26-30 by 15-18 size rule (First stitch, Short thread, Needlework too short; Up the seam, Home, Scarecrow too tall).

## Art judge fixes (after the first run of docs/art-judge.md)
- Rolling zooms in (`runScale`: 1.3× the sewing fit, the button at least about 40 px); sewing still shows the whole level. Zoom while sewing not done (pinch would clash with drawing).
- Hero 12% bigger with a pale outer edge, so it parts from gold and tan grounds. Pegs: one brass knob with a halo in every chapter. Pits fade to dark; side walls are darker than ground.
- Zipper: dark tape, metal teeth; pull is a slider, ring and felt tag; the basket draws in front of a zipper. Pockets: bigger, an open mouth, a symbol per pair (heart, star, moon, flower).
- Coat pocket palette is now olive corduroy (was the wardrobe's denim). Death marks are small yarn cross-stitches.
- Hints pop in solid. Phone: stars and time in pills, level name hidden while rolling. Levels: the next level is ringed, the list fades at the bottom. Title sign capped to the screen width.

## Rest while paused (2026-12-25)
- `frame()` drew the whole scene on every screen refresh even while paused (measured: up to 436 ms of work per second, about as much as rolling). Now it draws one picture and rests (2 to 7 ms). `resting` is reset by a new size, by coming back to the tab, and by `contextrestored`; anything new that changes the picture while paused must reset it too.
- Checked in headless Firefox at 1280x720 and 780x360: turning while paused, a wiped canvas, rolling on without a jump in time, sewing and the menu from pause. 72 tests pass. Not checked: a real phone, and how much battery it saves.
- Not changed: sewing, the menu and the title still draw at full speed, because things move there.
- Seen, not fixed: held upright at 360 px wide, the Home and sound buttons are cut off at the screen edges while rolling.

- 2026-12-25: `share.jpg` + tags in `index.html`: a shared link shows a picture.
