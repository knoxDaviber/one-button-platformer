# Queue
One card = one session = one branch in its own worktree. A session touches only the files on its card, runs `npm test` before it finishes, and never merges.
The lead session merges one branch at a time, runs `npm test` after each merge, then ticks the card. At most two sessions at once: the laptop has 8 GB.

## Can start now, side by side
- [ ] **Q1 Music and sound** (`src/sound.js`, its calls in `src/main.js`): a quiet tune per chapter made in code, mute covers it, sounds fit cloth and yarn.
- [ ] **Q2 Looks** (`src/render.js`): screenshot all 19 levels, list the weakest things, fix the worst three. Keep the frame rate on a small laptop.
- [ ] **Q3 Bug hunt** (reads everything, changes nothing): try to break sewing, swinging, pulling, the daily and saving; report with steps.

## Waits for the user's playtest
- [ ] **Q4 Chapter 3 complete** (`src/levels.js`): five more pull levels, if pulling feels good in the trial.
- [ ] **Q5 Feel** (`src/config.js`): speed, jump, swing and thread limits from the user's notes.

## Later
- [ ] **Q6 Chapter 4** (after Q4): jump, swing and pull combined. A press then depends on where the button is.
- [ ] **Q7 Phone** (after it is online): try it on a real phone in landscape, fix what is wrong.
