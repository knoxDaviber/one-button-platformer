# Handover
**Status (2026-12-25):** 19 levels in three chapters. Branch `sewing-fixes-and-music` (on top of `first-playable`) adds sewing fixes, music, a chapter celebration and first-time tips; not pushed. All 32 tests pass. The user has started playing.

## Built
- Sew first (limited thread, ends snap to pegs and cloth, undo), then the button rolls by itself with one button. Three star sequins per level.
- **1 The sewing table** (8 levels): a press jumps.
- **2 The barn** (8 levels): thread drawn down from a peg hangs; the button grabs it and swings, a press snips it. Ends at a scarecrow wearing the coat from chapter 1.
- **3 The music room** (3 trial levels): a press pulls the thread instead of jumping. Longer thread throws higher and sounds lower, the middle pulls hardest.
- **Daily:** one level a day, flipped left to right, about 6% spare thread, counts only with all three stars; streak saved in the browser.
- **Sewing:** a stitch stops at the first cloth in its way (`clearPath`). The spool counts each line as it will be sewn, snapping included, so the game and the level test agree on thread. While sewing, pointer positions use where the camera is heading, not where it is mid-zoom.
- **Music:** a tune per chapter in `src/sound.js` (music box waltz, barn hoedown, slow harp), written as note strings; mute covers it. Silent on the menu.
- **Chapter done:** the last level of a chapter plays a fanfare and drops a ribbon with felt confetti (`makeParty`/`drawParty` in `src/render.js`).
- **Tips once ever** (saved in `told`): after the first death, the Sew button and how to change the thread; on the first wall touch in the air, that a press jumps off walls.
- Space and Up arrow are separate keys now; a daily counts for the day it was opened on.
- `src/physics.js` rules, `src/thread.js` sewing, `src/daily.js` daily, `src/render.js` drawing, `src/main.js` screens and input, `src/config.js` all feel numbers.

## Checked
- Tests, per level: finishable, all stars in one run, impossible without thread or without pressing, works with six shaky sewings, possible as a daily. Tightest press window: about 133 ms.
- In a desktop browser at 1280x800 the bot won seven levels with three stars through the real page, the daily included. Phone sizes were looked at before the levels of chapters 2 and 3 became wide.

- Headless Firefox at 1280x800: page loads with no console errors, a drag through cloth stops at its edge, the first-death tip shows, music and fanfare start without errors, the celebration draws.

## Not checked
- A real phone or tablet, Safari, how the music and fanfare actually sound, whether it is fun. The wall-jump tip and a real chapter win were not triggered in the browser.
- Sewing needs a pointer; there is no keyboard way to draw.

## Next
See `docs/queue.md`. First: the user plays all three chapters and says what feels off.

## Open decisions
- Procedurally made dailies (see queue Q8): the user asked whether it is possible.
- Known, not fixed: pull strength measures a whole drawn line even where a too-steep part splits it in two. Six levels break the 26-30 by 15-18 size rule (First stitch, Short thread, Needlework too short; Up the seam, Home, Scarecrow too tall).
