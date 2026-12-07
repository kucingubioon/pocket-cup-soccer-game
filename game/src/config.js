// Pocket Cup — shared constants. One match is 2 minutes of play; the first
// team ahead at full time wins, a level score is a draw.
export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;
export const BEST_KEY = 'pocket-cup-best';

export const VIEW = { width: 1280, height: 720 };
// The pitch rect in view space. Stands sit above and below it.
export const PITCH = { x: 48, y: 118, width: 1184, height: 520 };
export const GOAL_MOUTH = 150; // goal mouth height, centred on the pitch
export const GOAL_DEPTH = 26;

export const HOME = 0;
export const AWAY = 1;
export const TEAMS = [
  {
    name: 'Ember Foxes',
    short: 'FOX',
    shirt: '#e8492f',
    trim: '#ffd166',
    shorts: '#ffffff',
    skin: ['#f2c89b', '#c98d5f', '#8d5a3b'],
  },
  {
    name: 'Azure Herons',
    short: 'HER',
    shirt: '#1f6fd6',
    trim: '#7fd4ff',
    shorts: '#0d2b52',
    skin: ['#f2c89b', '#c98d5f', '#8d5a3b'],
  },
];

// Formation spots as fractions of the pitch (x across, y down), from each
// team's own left. Roles: GK, DF, MF, FW.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5, num: 1 },
  { role: 'DF', x: 0.22, y: 0.26, num: 2 },
  { role: 'DF', x: 0.22, y: 0.74, num: 3 },
  { role: 'MF', x: 0.45, y: 0.5, num: 8 },
  { role: 'FW', x: 0.68, y: 0.5, num: 9 },
];

export const PLAYER_RADIUS = 17;
export const BALL_RADIUS = 9;
export const PLAYER_SPEED = 235;
export const SPRINT_SPEED = 305;
export const BALL_FRICTION = 0.35; // per second, exponential damping
export const SHOOT_SPEED = 640;
export const PASS_SPEED = 430;
export const TACKLE_RANGE = 34;
export const TACKLE_COOLDOWN = 0.9;
export const KICK_COOLDOWN = 0.35;
export const GOAL_PAUSE = 2.6; // seconds the goal banner shows
export const STAMINA_MAX = 100;

// Difficulty select (picked on the title screen, keys 1/2/3, arrows, or a
// click). Each level tunes the same three levers: how fast the Herons' AI
// closes you down, how far out they dare to shoot, and how fast sprinting
// drains your stamina. Normal is the even game the attract match plays.
export const DIFFICULTY_ORDER = ['easy', 'normal', 'hard'];
export const DIFFICULTIES = {
  easy: { label: 'Easy', aiSpeed: 0.82, shootRange: 0.85, staminaDrain: 0.6, blurb: 'Gentle Herons · kind stamina' },
  normal: { label: 'Normal', aiSpeed: 1, shootRange: 1, staminaDrain: 1, blurb: 'Even sides · honest stamina' },
  hard: { label: 'Hard', aiSpeed: 1.18, shootRange: 1.18, staminaDrain: 1.5, blurb: 'Quick Herons · heavy legs' },
};
// Click boxes for the three options on the title panel (view space, 1280x720).
export const DIFF_BOXES = [
  { key: 'easy', x: 354, y: 492, w: 180, h: 36 },
  { key: 'normal', x: 550, y: 492, w: 180, h: 36 },
  { key: 'hard', x: 746, y: 492, w: 180, h: 36 },
];
