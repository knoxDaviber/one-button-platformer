// Makes the day's level off the main thread: the bot needs a second or two to prove it fair.
import { dailyMade } from './generate.js';
onmessage = ({ data: day }) => postMessage(dailyMade(day));
