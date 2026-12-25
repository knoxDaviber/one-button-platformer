// Every number that decides how the game feels. Distances are in tiles, times in seconds.
// After a change run `npm test`: it tells you if a level became impossible or too tight.
export const HZ = 120; // physics steps per second

export const FEEL = {
  speed: 6,            // rolling speed, also along a slope
  jump: 18.5,          // take-off speed; a full hold rises about 3 tiles
  gravity: 60,
  maxFall: 20,
  cut: 0.45,           // upward speed kept when you let go early
  hangSpeed: 4,        // slower than this near the top of a held jump...
  hangGravity: 0.5,    // ...and gravity is this much weaker
  coyote: 0.09,        // you can still jump this long after rolling off an edge
  buffer: 0.1,         // a press this early still counts when you land
  wallJump: 17.5,
  wallSlide: 4,        // fastest slide down a wall
  wallGrace: 0.09,     // you can still wall-jump this long after leaving the wall
  bounce: 27,          // elastic launches you about 6 tiles up
  nudge: 0.35,         // slide past a ceiling corner instead of bumping it
  stepUp: 0.3,         // just missing a ledge by this much still gets you on it
  swingReach: 0.75,    // how close to a hanging thread's end the button grabs it
  swingAngle: 70,      // degrees; every swing goes this far to both sides
  swingGravity: 26,    // lower is a slower, calmer swing
  flingGravity: 0.45,  // the pull while flying off a snipped thread, until you touch something
  pullMin: 8,          // in pull levels: launch speed at the very end of a thread...
  pullPerTile: 1.3,    // ...plus this for every tile of thread, in full at its middle
  pullMax: 20,
  pullCharge: 0.45,    // holding this long draws the thread all the way down
  pullTap: 0.35,       // a quick tap still throws this much of a full pull
  pullSlow: 0.5,       // drawn all the way down, the button rolls this much slower
  starReach: 0.8,      // how close counts as collecting a sequin
};

export const THREAD = {
  maxSlope: 2,         // steeper thread (about 63 degrees) is too loose to roll on
  snap: 1,             // a thread end this close to a peg or a cloth top gets sewn to it
  touch: 26,           // for a finger, snap reaches at least this many screen pixels...
  touchMax: 1.5,       // ...but never more than this many tiles
  stitch: 0.4,         // distance between the points of a sewn line
};

export const SIZE = 0.36;      // half the button's collision box
export const PIN = 0.26;       // half the width of a pin's deadly part
export const RESPAWN = 0.6;    // from dying to rolling again: long enough to see what happened
export const MIN_WINDOW = 0.1; // the bot test fails if a level needs a press more exact than this
