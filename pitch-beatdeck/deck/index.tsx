import { defineDeck } from 'beatdeck';
import '../themes/neutral.css';
import '../themes/refcheck.css';
import './deck.css';
import { config } from './deck.config';
import { SCENES } from './scenes';
import { Open } from './scenes/01-Open';
import { Problem } from './scenes/02-Problem';
import { Voices } from './scenes/03-Voices';
import { Solution } from './scenes/04-Solution';
import { Demo } from './scenes/05-Demo';
import { Cost } from './scenes/06-Cost';
import { Business } from './scenes/07-Business';
import { Next } from './scenes/08-Next';

/** Every layer of the stage, back to front. All stay mounted; each shows itself for its own scene. */
function Stage() {
  return (
    <>
      <Open />
      <Problem />
      <Voices />
      <Solution />
      <Demo />
      <Cost />
      <Business />
      <Next />
    </>
  );
}

export default defineDeck({
  id: 'refcheck',
  title: config.title,
  lang: 'en',
  scenes: SCENES,
  Stage,
  // The app's own top bar is drawn inside each scene (parts.tsx → Top), so no default chrome.
  Chrome: null,
  fonts: ['400 100px "Inter Variable"', '600 100px "Inter Variable"'],
  qrUrl: config.qrUrl,
});
