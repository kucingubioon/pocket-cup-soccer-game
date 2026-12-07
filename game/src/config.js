// Pocket Cup — every tuning number, colour and layout constant in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

// The pitch sits inside the canvas with room for the scoreboard strip on top.
export const PITCH = { left: 64, right: 1216, top: 96, bottom: 648 };
export const GOAL = { halfMouth: 78, depth: 26 };
export const GOAL_CY = (PITCH.top + PITCH.bottom) / 2;

export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;
export const GOAL_BANNER_SECONDS = 1.8;

export const BALL = { radius: 8, friction: 1.7, stopSpeed: 14, trapSpeed: 620 };

export const PLAYER = {
  radius: 13,
  baseSpeed: 205,
  sprintMul: 1.42,
  dribbleMul: 0.92,
  staminaMax: 100,
  staminaDrain: 26,
  staminaRegen: 16,
  tackleRange: 34,
  tackleCooldown: 1.5,
  stealProtection: 0.7,
  trapRadius: 22,
};

// Speed by role, so the striker is the quickest and the keeper the slowest.
export const ROLE_SPEED = { GK: 192, DF: 200, MF: 210, FW: 220 };
export const ROLE_NUMBER = { GK: 1, DF: 4, MF: 8, FW: 9 };

export const TEAMS = [
  {
    name: 'Ember Foxes',
    short: 'FOX',
    shirt: '#e2483d',
    trim: '#ffd166',
    dark: '#8f1d16',
    attack: 1, // Foxes attack the right-hand goal.
  },
  {
    name: 'Azure Herons',
    short: 'HER',
    shirt: '#2f6fd0',
    trim: '#bfe3ff',
    dark: '#173f7d',
    attack: -1, // Herons attack the left-hand goal.
  },
];

// Kickoff shape as fractions of the pitch (x across, y down), written for a team
// attacking right; the other team mirrors x. Roles: GK, DF, DF, MF, FW.
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.22, y: 0.26 },
  { role: 'DF', x: 0.22, y: 0.74 },
  { role: 'MF', x: 0.42, y: 0.5 },
  { role: 'FW', x: 0.58, y: 0.5 },
];

export const DIFFICULTY = [
  {
    id: 'easy',
    label: 'Easy',
    blurb: 'Relaxed Herons — slower, shorter shots, kind stamina.',
    aiSpeed: 0.82,
    aiShot: 0.85,
    staminaDrain: 0.6,
  },
  {
    id: 'normal',
    label: 'Normal',
    blurb: 'A fair Cup tie — the Herons play at full pace.',
    aiSpeed: 1.0,
    aiShot: 1.0,
    staminaDrain: 1.0,
  },
  {
    id: 'hard',
    label: 'Hard',
    blurb: 'Ruthless Herons — faster, shoot from further, sprint costs more.',
    aiSpeed: 1.18,
    aiShot: 1.18,
    staminaDrain: 1.5,
  },
];

export const DIFF_BOXES = { y: 428, width: 236, height: 76, gap: 28 };

export const PALETTE = {
  backdrop: '#0d1f14',
  stripeA: '#37a657',
  stripeB: '#2f9a4d',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  panel: 'rgba(10, 26, 16, 0.88)',
  panelEdge: '#ffd166',
  text: '#f4f7f2',
  muted: '#c8d6c9',
  gold: '#ffd166',
  ball: '#f8f8f2',
  shadow: 'rgba(0,0,0,0.28)',
  stamina: '#7ee787',
  staminaLow: '#ff7b72',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
