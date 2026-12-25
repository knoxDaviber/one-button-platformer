# Queue
One card = one session = one branch in its own worktree. A session touches only the files on its card, runs `npm test` before it finishes, and never merges.
The lead session merges one branch at a time, runs `npm test` after each merge, then ticks the card. At most two sessions at once: the laptop has 8 GB.

## Can start now, side by side
- [x] **Q1 Music and sound** (placeholder tunes and a chapter fanfare done; real sound check still open) (`src/sound.js`, its calls in `src/main.js`): a quiet tune per chapter made in code, mute covers it, sounds fit cloth and yarn.
- [ ] **Q2 Looks** (`src/render.js`): screenshot all 19 levels, list the weakest things, fix the worst three. Keep the frame rate on a small laptop.
- [x] **Q3 Bug hunt** (done; sewing, key and midnight-daily bugs fixed) (reads everything, changes nothing): try to break sewing, swinging, pulling, the daily and saving; report with steps.

## Waits for the user's playtest
- [x] **Q4 Chapter 3 complete** (`src/levels.js`): five more pull levels, if pulling feels good in the trial.
- [ ] **Q5 Feel** (`src/config.js`): speed, jump, swing and thread limits from the user's notes.

## Later
- [x] **Q6 Chapters 4 to 6**: jump + pull, swing + pull, all three (6 levels each).
- [ ] **Q9 Scenery for chapters 4 to 6** (`src/render.js`): attic beams, garden flowers, wardrobe hangers instead of hills.
- [x] **Q8 Made dailies** (`src/daily.js`, a new `src/generate.js`): build a level from a seed of the day out of hand-made pieces, keep it only if the bot finishes it with all stars.
- [x] **Q10 Pockets, zippers and spools**: chapters 7 and 8.
- [ ] **Q7 Phone** (online now; layout, magnifier and full screen done): try it on a real phone in landscape, fix what is wrong.
