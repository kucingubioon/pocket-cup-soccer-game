// Pocket Cup — keyboard and pointer input. Held keys steer every frame; one-shot
// presses (shoot release, pass, switch, pause, mute, difficulty) are queued as
// bit flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice. Pointer clicks come back in logical 1280x720
// coordinates, so the loop can hit-test the difficulty boxes or pass toward them.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_SWITCH = 8;
export const ACTION_PASS = 16;
export const ACTION_SHOOT_DOWN = 32;
export const ACTION_SHOOT_UP = 64;
export const ACTION_DIFF_LEFT = 128;
export const ACTION_DIFF_RIGHT = 256;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const DIFF_KEYS = { Digit1: 0, Digit2: 1, Digit3: 2 };

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false, sprint: false };
  let actions = 0;
  let diffPick = -1;
  let click = null;
  let spaceHeld = false;

  function toLogical(event) {
    const rect = target.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) {
      held.left = true;
      if (!event.repeat) actions |= ACTION_DIFF_LEFT;
    } else if (RIGHT.has(event.code)) {
      held.right = true;
      if (!event.repeat) actions |= ACTION_DIFF_RIGHT;
    }
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.sprint = true;
    else if (event.code === 'Space') {
      if (!event.repeat) {
        actions |= ACTION_CONFIRM | ACTION_SHOOT_DOWN;
        spaceHeld = true;
      }
    } else if (event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (event.code === 'KeyC') {
      if (!event.repeat) actions |= ACTION_SWITCH;
    } else if (event.code === 'KeyX') {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (event.code in DIFF_KEYS) {
      if (!event.repeat) diffPick = DIFF_KEYS[event.code];
    } else return;
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.sprint = false;
    else if (event.code === 'Space') {
      spaceHeld = false;
      actions |= ACTION_SHOOT_UP;
    }
  });

  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    held.up = false;
    held.down = false;
    held.left = false;
    held.right = false;
    held.sprint = false;
    if (spaceHeld) {
      spaceHeld = false;
      actions |= ACTION_SHOOT_UP;
    }
  });

  target.addEventListener('pointerdown', (event) => {
    click = toLogical(event);
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  });

  return {
    /** Steering vector for this frame: each axis -1, 0 or 1, normalised. */
    move() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      return { x, y, sprint: held.sprint };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A difficulty number key pressed since the last call (0, 1, 2), else -1. */
    takeDiffPick() {
      const picked = diffPick;
      diffPick = -1;
      return picked;
    },
    /** The last pointer click in logical coordinates, or null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
