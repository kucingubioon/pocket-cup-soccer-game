// Screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh match with both teams on AI (attract mode), so
// the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { EVENT_GOAL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { STEP } from './config.js';

const IDLE = { dx: 0, dy: 0, sprint: false, shoot: 0, pass: null, clickPass: null };

function sim(world, seconds, stopOn) {
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    events = world.step(STEP, IDLE, true);
    if (stopOn && (events & stopOn)) return events;
    if (world.state.phase === 'over') return events;
  }
  return events;
}

/** Stage `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    sim(world, 38, 0);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'goal') {
    // Play until somebody scores (a full match at most), then hold the
    // celebration a beat so the GOAL banner is in the frame.
    let scored = false;
    for (let round = 0; round < 4 && !scored; round += 1) {
      const events = sim(world, 150, EVENT_GOAL);
      scored = (events & EVENT_GOAL) !== 0 || world.state.phase === 'goal';
      if (world.state.phase === 'over') { world.reset(); }
    }
    if (world.state.phase === 'goal') sim(world, 0.9, 0);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'end') {
    sim(world, 400, EVENT_OVER);
    return { screen: SCREEN_OVER, best: '' };
  }
  // start: a few seconds of attract play behind the title panel.
  sim(world, 6, 0);
  return { screen: SCREEN_TITLE, best: '' };
}
