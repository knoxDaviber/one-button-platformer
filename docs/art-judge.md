# Art judge
A fresh pair of eyes on how the game looks, from screenshots only. Run it after a visual change.

1. Serve the game, then `node tools/shots.mjs http://127.0.0.1:PORT/ shots` (about a minute; needs Firefox). It saves about 36 screenshots: the title for a new and a returning player, the levels, phone sizes, every chapter's card, a sewn level and a rolling moment from every chapter, a death and its hint, the finish and the won card.
2. Give a reviewer who has not worked on the art the screenshots and this page, and ask for the report below. It changes nothing.

## What the game wants to look like
Handmade: felt, denim, corduroy and yarn, all drawn in code, cosy and cute. The hero is a gold coat button with a face; the goal is a sewing basket of buttons. One button to play, so the screen must say at a glance where the button is, what kills it, where it goes, and what thread you have sewn.

## Judge every screenshot on
1. **Read at a glance** (most important): the hero, the goal, pins, pegs, pockets, zippers and spools, and your sewn thread each stand out from the background within a second, on a phone too.
2. **Hierarchy**: the eye goes first to what matters now (the hero while rolling, the level and the thread while sewing, the Play button on the title). Nothing decorative competes with it.
3. **One style**: everything looks like the same handmade world: the same light, shadows, outline weights, stitching and fabric. Nothing looks like flat vector clip art next to textured cloth, or the reverse.
4. **Colour**: each chapter's palette is pleasant and different from the others; enough contrast between the play area and the background; no muddy or clashing pairs.
5. **The hero**: charming, reads as a button with a face at its real size, its face clear without heavy outlines.
6. **Interface**: buttons, labels, the thread gauge, tips and cards are legible, consistent, and don't cover the play area or the hero.
7. **Polish**: nothing cut off, overlapping, misaligned, blurry, too small to read, or left over from a bug.

## Report
- A score of 1 to 5 for each of the seven, for the game as a whole, with one sentence each.
- The ten most important problems, worst first. Each: the screenshot names, what is wrong, why it matters to a player, and a concrete fix (what to change and roughly how), small enough to do in one sitting.
- Three things that work well and must be kept.
- Be specific and blunt. "The pins in ch5 are the same colour as the floor trim" helps; "colours could be improved" does not.
