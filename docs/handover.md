# Handover
**Status (2026-12-25):** first playable version on branch `first-playable`: eight levels, sewing, jumping, sound, best times. All tests pass. No person has played it yet.

## Built
- Sew first (limited thread, ends snap to nearby cloth, undo), then the button rolls by itself; Space, click or tap jumps, hold for higher. Walls turn it round, or can be jumped off. Elastic launches it.
- After a fall it rolls again at once with the same thread. "Sew" goes back to change it. Escape does the same.
- `src/physics.js` rules, `src/thread.js` sewing, `src/render.js` drawing, `src/main.js` screens and input, `src/config.js` all feel numbers.
- The first plan (jump only, no drawing) had beads and falling patches; both were dropped when drawing came in.

## Checked
- Tests: every level finishable with its sample sewing and with six shaky versions of it, impossible without thread, impossible without pressing. Tightest press window: about 167 ms (level 7).
- In a desktop browser at 390x844, 844x390 and 1280x800: sewing by dragging, rolling, jumping, winning, saved best time.

## Not checked
- A real phone or tablet, Safari, Firefox, and how the sounds sound.
- Whether it is fun, and whether the thread limits are the right size.
- Sewing needs a pointer; there is no keyboard way to draw.

## Next
1. The user plays all eight and says what feels off: jump height and speed, thread limits, level length (a run is 4 to 8 seconds).
2. Then: more levels or longer ones, music, a real name.

**Open decisions:** merge and turn on GitHub Pages (needed to play on a phone), final name.
