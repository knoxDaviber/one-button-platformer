# Handover
**Status (2026-12-25):** 19 levels in three chapters on branch `first-playable`, not pushed. All 30 tests pass. No person has played it yet.

## Built
- Sew first (limited thread, ends snap to pegs and cloth, undo), then the button rolls by itself with one button. Three star sequins per level.
- **1 The sewing table** (8 levels): a press jumps.
- **2 The barn** (8 levels): thread drawn down from a peg hangs; the button grabs it and swings, a press snips it. Ends at a scarecrow wearing the coat from chapter 1.
- **3 The music room** (3 trial levels): a press pulls the thread instead of jumping. Longer thread throws higher and sounds lower, the middle pulls hardest.
- **Daily:** one level a day, flipped left to right, about 6% spare thread, counts only with all three stars; streak saved in the browser.
- `src/physics.js` rules, `src/thread.js` sewing, `src/daily.js` daily, `src/render.js` drawing, `src/main.js` screens and input, `src/config.js` all feel numbers.

## Checked
- Tests, per level: finishable, all stars in one run, impossible without thread or without pressing, works with six shaky sewings, possible as a daily. Tightest press window: about 133 ms.
- In a desktop browser at 1280x800 the bot won seven levels with three stars through the real page, the daily included. Phone sizes were looked at before the levels of chapters 2 and 3 became wide.

## Not checked
- A real phone or tablet, Safari, Firefox, how it sounds, whether it is fun.
- Sewing needs a pointer; there is no keyboard way to draw.

## Next
See `docs/queue.md`. First: the user plays all three chapters and says what feels off.
