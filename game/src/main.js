// Pocket Cup — boot and the one loop. The match advances in fixed 1/60 s
// steps; the renderer paints what is there. Screens: title, play, paused,
// full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, DIFF_BOXES, HOME, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_SAVE, EVENT_WHISTLE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SWITCH, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createSound } from './sound.js';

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

function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, JSON.stringify(value)); } catch { /* private mode */ }
}

function bestText(best) { return best ? best.text : ''; }

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let muted = false;

  function announce(message) { status.textContent = message; }

  function startGame() {
    sound.unlock();
    world.reset();
    world.setDifficulty(input.difficulty);
    input.takeClickPass();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick off. Ember Foxes against Azure Herons, two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const s = world.state.score;
    if (s[HOME] > s[1 - HOME]) {
      const gd = s[HOME] - s[1 - HOME];
      if (!best || gd > best.gd || (gd === best.gd && s[HOME] > best.gf)) {
        best = { gd, gf: s[HOME], text: `FOX ${s[HOME]} – ${s[1 - HOME]} HER` };
        saveBest(best);
      }
    }
    announce(`Full time. Foxes ${s[HOME]}, Herons ${s[1 - HOME]}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_KICK) sound.kick();
    if (events & EVENT_SAVE) sound.save();
    if (events & EVENT_GOAL) {
      sound.goal();
      const s = world.state.score;
      announce(`Goal! Foxes ${s[HOME]}, Herons ${s[1 - HOME]}.`);
    }
    if (events & EVENT_OVER) { sound.whistle(true); endGame(); }
    else if (events & EVENT_WHISTLE) sound.whistle(false);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (muted !== input.muted) { muted = input.muted; sound.setMuted(muted); }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED; announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY; announce('Playing.');
    }
    if (actions & ACTION_SWITCH && screen === SCREEN_PLAY) {
      // Cycle the human's player through the outfield Foxes.
      const order = [4, 3, 2, 1];
      const at = order.indexOf(world.state.controlled);
      world.state.controlled = order[(at + 1) % order.length];
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { dx: 0, dy: 0, sprint: false, shoot: 0, pass: null, clickPass: null }, true);
      return;
    }
    const inputState = {
      dx: input.direction().x,
      dy: input.direction().y,
      sprint: input.sprint,
      shoot: input.takeShoot(),
      pass: input.takePass(),
      clickPass: input.takeClickPass(),
    };
    handleEvents(world.step(STEP, inputState, false));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Only the title screen lets the arrow keys retune the difficulty.
    input.setTitleActive(screen === SCREEN_TITLE);
    // Keep the title panel showing the live pick: the renderer reads the
    // world's difficulty, and the pick only becomes the match's at kick-off.
    if (screen === SCREEN_TITLE) world.setDifficulty(input.difficulty);
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, bestText(best));
  }

  // Clicking the title / full-time panel kicks off, like Enter does — except
  // a click on a difficulty box, which only picks that difficulty.
  canvas.addEventListener('mousedown', (e) => {
    if (screen === SCREEN_TITLE) {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      for (const box of DIFF_BOXES) {
        if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
          input.setDifficulty(box.key);
          return;
        }
      }
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Pocket Cup. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
