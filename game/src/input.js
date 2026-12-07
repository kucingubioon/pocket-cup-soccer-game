// Keyboard + mouse input. The game reads it once per frame; edges are
// consumed, so a tap fires exactly once.
import { DIFFICULTIES, DIFFICULTY_ORDER } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWITCH = 4;

export function createInput(canvas) {
  const keys = new Set();
  let shootStart = -1; // performance.now() when Space went down, else -1
  let shootPower = 0; // set on Space release, read once by takeShoot()
  let passDir = null;
  let clickPass = null;
  let actions = 0;
  let muted = false;
  // Difficulty picked on the title screen (1/2/3, left/right arrows, or a
  // click on the boxes). Only the title screen may change it: main.js flips
  // titleActive with the screen, so arrow presses mid-match never retune.
  let difficulty = 'normal';
  let titleActive = false;

  function setDifficulty(key) {
    if (DIFFICULTIES[key]) difficulty = key;
  }
  function cycleDifficulty(dir) {
    const at = DIFFICULTY_ORDER.indexOf(difficulty);
    const next = (at + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length;
    difficulty = DIFFICULTY_ORDER[next];
  }

  function dirFromKeys() {
    let x = 0; let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    return { x, y };
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') {
      shootStart = performance.now();
      e.preventDefault();
    }
    if (e.code === 'KeyX') {
      const d = dirFromKeys();
      passDir = d.x === 0 && d.y === 0 ? { x: 1, y: 0 } : d;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') actions |= ACTION_CONFIRM;
    if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION_PAUSE;
    if (e.code === 'KeyC') actions |= ACTION_SWITCH;
    if (e.code === 'KeyM') muted = !muted;
    if (titleActive) {
      if (e.code === 'Digit1') setDifficulty('easy');
      if (e.code === 'Digit2') setDifficulty('normal');
      if (e.code === 'Digit3') setDifficulty('hard');
      if (e.code === 'ArrowLeft') cycleDifficulty(-1);
      if (e.code === 'ArrowRight') cycleDifficulty(1);
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space' && shootStart >= 0) {
      const held = (performance.now() - shootStart) / 1000;
      shootPower = Math.min(1.25, 0.75 + held * 0.9);
      shootStart = -1;
    }
  });
  window.addEventListener('blur', () => { keys.clear(); shootStart = -1; });

  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    clickPass = { x, y };
  });

  return {
    direction() { return dirFromKeys(); },
    get sprint() { return keys.has('ShiftLeft') || keys.has('ShiftRight'); },
    takeShoot() { const p = shootPower; shootPower = 0; return p; },
    takePass() { const p = passDir; passDir = null; return p; },
    takeClickPass() { const p = clickPass; clickPass = null; return p; },
    takeActions() { const a = actions; actions = 0; return a; },
    get muted() { return muted; },
    get difficulty() { return difficulty; },
    setDifficulty,
    setTitleActive(active) { titleActive = active; },
  };
}
