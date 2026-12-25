# Loose Button
A coat button has come off and rolls home. Sew it a path with the thread you have, press Go, then press to jump.

- **Play:** https://knoxdaviber.github.io/one-button-platformer/ (phone or desktop; on an iPhone, Share > Add to Home Screen gives the full screen).
- **Run it yourself:** `npm start`, then open http://localhost:8000. Nothing to install; it only needs Python 3 for the little web server.
- **Test:** `npm test` (Node 22 or newer). A bot plays every level with the game's own physics. A level fails if the bot can't finish it with its sample sewing, if it can be finished without sewing or without jumping, if a press has to be too exact, or if a shaky hand's sewing doesn't work.
- **Change the feel:** all numbers are in `src/config.js`.
- **Change a level:** draw it with letters in `src/levels.js`; the letters are explained at the top of `src/physics.js`.
