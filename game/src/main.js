// Pocket Cup — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between four screens: title (with a live attract match behind it), play,
// paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { DIFFICULTY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_FULLTIME,
  EVENT_GOAL,
  EVENT_KICK,
  EVENT_PASS,
  EVENT_SAVE,
  EVENT_TACKLE,
  createWorld,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_DIFF_LEFT,
  ACTION_DIFF_RIGHT,
  ACTION_MUTE,
  ACTION_PASS,
  ACTION_PAUSE,
  ACTION_SHOOT_DOWN,
  ACTION_SHOOT_UP,
  ACTION_SWITCH,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, hitDifficulty } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function announce(message) {
  if (status) status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  const view = { diffIndex: 1, muted: false };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, view);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let diffIndex = 1;
  let accumulator = 0;
  let last = performance.now();
  // The attract match behind the title runs on its own clock.
  let attractClock = 0;

  function view() {
    return { diffIndex, muted: sound.muted };
  }

  function kickOff() {
    world.reset(diffIndex);
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.whistle('kickoff');
    announce(`Kickoff. Ember Foxes versus Azure Herons, ${DIFFICULTY[diffIndex].label} difficulty.`);
  }

  function fullTime() {
    screen = SCREEN_OVER;
    sound.whistle('full');
    const s = world.state.score;
    announce(`Full time. Ember Foxes ${s[0]}, Azure Herons ${s[1]}.`);
  }

  function playEventSounds(events) {
    if (events & EVENT_KICK) sound.kick(world.state.charge);
    if (events & EVENT_PASS) sound.pass();
    if (events & EVENT_TACKLE) sound.tackle();
    if (events & EVENT_SAVE) sound.save();
    if (events & EVENT_GOAL) {
      sound.goal();
      const s = world.state.score;
      announce(`Goal! Ember Foxes ${s[0]}, Azure Herons ${s[1]}.`);
    }
    if (events & EVENT_FULLTIME) fullTime();
  }

  function handleTitleInput() {
    const actions = input.takeActions();
    const picked = input.takeDiffPick();
    if (picked >= 0) {
      diffIndex = picked;
      sound.click();
      return;
    }
    if (actions & ACTION_DIFF_LEFT) {
      diffIndex = (diffIndex + DIFFICULTY.length - 1) % DIFFICULTY.length;
      sound.click();
      return;
    }
    if (actions & ACTION_DIFF_RIGHT) {
      diffIndex = (diffIndex + 1) % DIFFICULTY.length;
      sound.click();
      return;
    }
    const click = input.takeClick();
    if (click) {
      const box = hitDifficulty(click.x, click.y);
      if (box >= 0) {
        diffIndex = box;
        sound.click();
        return;
      }
      kickOff();
      return;
    }
    if (actions & ACTION_CONFIRM) kickOff();
  }

  function handlePlayInput() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      sound.setMuted(!sound.muted);
      announce(sound.muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return null;
    }
    const move = input.move();
    const click = input.takeClick();
    return {
      mx: move.x,
      my: move.y,
      sprint: move.sprint,
      spaceDown: !!(actions & ACTION_SHOOT_DOWN),
      spaceUp: !!(actions & ACTION_SHOOT_UP),
      pass: !!(actions & ACTION_PASS),
      switch: !!(actions & ACTION_SWITCH),
      click,
    };
  }

  function handlePausedInput() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) sound.setMuted(!sound.muted);
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    input.takeClick();
  }

  function handleOverInput() {
    const actions = input.takeActions();
    input.takeClick();
    if (actions & ACTION_CONFIRM) {
      screen = SCREEN_TITLE;
      world.reset(diffIndex);
      attractClock = 0;
      announce('Pocket Cup. Pick a difficulty and press Space to kick off.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract match: both sides AI, restarting itself at full time.
      const events = world.step(STEP, null, true);
      if (events & EVENT_FULLTIME) {
        world.reset(diffIndex);
        attractClock = 0;
      } else {
        attractClock += STEP;
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const snapshot = handlePlayInput();
    if (snapshot === null) return;
    const events = world.step(STEP, snapshot, false);
    playEventSounds(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_TITLE) handleTitleInput();
    else if (screen === SCREEN_PAUSED) handlePausedInput();
    else if (screen === SCREEN_OVER) handleOverInput();
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
      step();
      accumulator -= STEP;
    }
    if (screen === SCREEN_PAUSED || screen === SCREEN_OVER) accumulator = 0;
    renderer.draw(world.state, screen, view());
  }

  // Leaving the tab pauses a running game rather than letting the Cup run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  world.reset(diffIndex);
  announce('Pocket Cup. Pick a difficulty and press Space to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
