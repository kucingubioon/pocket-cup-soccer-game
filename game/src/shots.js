// Pocket Cup — the screenshot scenes behind ?shot=start|play|goal|end. Each one
// plays the real rules forward from a fresh world with the AI driving both
// sides, so the frame is what a short match really looks like and the same seed
// always gives the same frame.
import { EVENT_FULLTIME, EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { STEP } from './config.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 35;
const GOAL_CAP_SECONDS = 118;
const END_CAP_SECONDS = 130;

function runFor(world, seconds, stopOn) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, null, true);
    if (stopOn !== undefined && events & stopOn) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset(1);
  if (name === 'play') {
    runFor(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    const events = runFor(world, GOAL_CAP_SECONDS, EVENT_GOAL);
    if (!(events & EVENT_GOAL)) {
      // A goalless sim to the cap: stage one by hand so the shot still shows
      // the banner it is named for, exactly as a real goal would record it.
      world.scriptGoal(0);
    }
    runFor(world, 0.4);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    runFor(world, END_CAP_SECONDS, EVENT_FULLTIME);
    return { screen: SCREEN_OVER };
  }
  runFor(world, START_SECONDS);
  return { screen: SCREEN_TITLE };
}
