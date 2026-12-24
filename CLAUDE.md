# One-button platformer (working title)
A small browser platformer about a coat button ("Loose Button"). First you draw a path with a limited length of thread, then the button rolls by itself and your only input is jump.
Read `docs/handover.md` first, and update it after each finished task: what's done, what's next, open decisions.

## Rules
- Plain JavaScript modules and Canvas 2D. No build step, no dependencies.
- While rolling there is one input: Space, click or a tap anywhere. Sewing is dragging. Must work on a phone screen and on desktop.
- Levels are wide, about 26 to 30 by 15 to 18 tiles. The user plays in landscape; tall levels looked far too small.
- Every chapter has its own mechanic: 1 jump, 2 hang from pegs and snip, 3 pull the thread. Later chapters combine them.
- Look: handmade felt, denim and yarn (in the spirit of Kirby's Epic Yarn, never its characters or art), all drawn in code.
- Feel numbers live only in `src/config.js`. Run `npm test` after changing them or a level.
- The level test uses the same physics code as the game. Every level must be proven finishable by it.
- Never write personal details (names, emails, home paths, addresses) in files or commits. Commit as the GitHub noreply address.
- No Claude attribution lines in commit messages or pull requests.
- Keep replies short. Say plainly what was not tested.
