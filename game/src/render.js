// Pocket Cup — drawing only: the world's state and the current screen in, pixels
// out. The 1280x720 playfield is scaled to fit the window and centred. Flat
// colours, canvas text, no images, no network.
import {
  DIFF_BOXES,
  DIFFICULTY,
  FIELD,
  FONT,
  GOAL,
  GOAL_CY,
  MATCH_SECONDS,
  PALETTE,
  PITCH,
  PLAYER,
  TEAMS,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const STRIPES = 12;
const TRAIL_MAX = 10;

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

function clockText(seconds) {
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function diffBoxRect(index) {
  const total = DIFF_BOXES.width * DIFFICULTY.length + DIFF_BOXES.gap * (DIFFICULTY.length - 1);
  const x0 = (FIELD.width - total) / 2;
  return {
    x: x0 + index * (DIFF_BOXES.width + DIFF_BOXES.gap),
    y: DIFF_BOXES.y,
    w: DIFF_BOXES.width,
    h: DIFF_BOXES.height,
  };
}

/** Which difficulty box (if any) a logical point falls in; -1 for none. */
export function hitDifficulty(x, y) {
  for (let i = 0; i < DIFFICULTY.length; i += 1) {
    const r = diffBoxRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  const trail = [];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const left = side === 0;
      const gx = left ? PITCH.left : PITCH.right;
      const x0 = left ? gx - GOAL.depth : gx;
      const y0 = GOAL_CY - GOAL.halfMouth;
      const y1 = GOAL_CY + GOAL.halfMouth;
      // Net: pale mesh inside the frame.
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(x0, y0, GOAL.depth, y1 - y0);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 1;
      for (let gy = y0 + 13; gy < y1; gy += 13) {
        context.beginPath();
        context.moveTo(x0, gy);
        context.lineTo(x0 + GOAL.depth, gy);
        context.stroke();
      }
      for (let gx2 = x0 + 13; gx2 < x0 + GOAL.depth; gx2 += 13) {
        context.beginPath();
        context.moveTo(gx2, y0);
        context.lineTo(gx2, y1);
        context.stroke();
      }
      // Posts and crossbar.
      context.strokeStyle = '#ffffff';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(gx, y0);
      context.lineTo(x0 + (left ? 0 : GOAL.depth), y0);
      context.lineTo(x0 + (left ? 0 : GOAL.depth), y1);
      context.lineTo(gx, y1);
      context.stroke();
    }
  }

  function drawPitch() {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const stripeW = (PITCH.right - PITCH.left) / STRIPES;
    for (let i = 0; i < STRIPES; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      context.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line, centre circle and spot.
    context.beginPath();
    context.moveTo((PITCH.left + PITCH.right) / 2, PITCH.top);
    context.lineTo((PITCH.left + PITCH.right) / 2, PITCH.bottom);
    context.stroke();
    context.beginPath();
    context.arc((PITCH.left + PITCH.right) / 2, GOAL_CY, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc((PITCH.left + PITCH.right) / 2, GOAL_CY, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, six-yard boxes, spots and corner arcs.
    for (const side of [0, 1]) {
      const left = side === 0;
      const gx = left ? PITCH.left : PITCH.right;
      const dir = left ? 1 : -1;
      context.strokeRect(left ? gx : gx - 168, GOAL_CY - 132, 168, 264);
      context.strokeRect(left ? gx : gx - 64, GOAL_CY - 78, 64, 156);
      context.beginPath();
      context.arc(gx + dir * 118, GOAL_CY, 4, 0, Math.PI * 2);
      context.fill();
      for (const cy of [PITCH.top, PITCH.bottom]) {
        context.beginPath();
        context.arc(gx, cy, 18, left ? 0 : Math.PI / 2, left ? Math.PI / 2 : Math.PI);
        context.stroke();
      }
    }
    drawGoals();
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (ball.owner === null && speed > 320) {
      trail.push({ x: ball.x, y: ball.y, a: 0.5 });
      if (trail.length > TRAIL_MAX) trail.shift();
    } else if (trail.length > 0) {
      trail.shift();
    }
    for (let i = 0; i < trail.length; i += 1) {
      const t = trail[i];
      context.fillStyle = `rgba(255,255,255,${(t.a * (i + 1)) / trail.length})`;
      context.beginPath();
      context.arc(t.x, t.y, 5, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x + 3, ball.y + 5, 9, 4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#22252a';
    context.beginPath();
    context.arc(ball.x - 2, ball.y - 2, 3, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0,0,0,0.35)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(ball.x, ball.y, 8, 0, Math.PI * 2);
    context.stroke();
  }

  function drawPlayers(state, screen) {
    const controlled = state.players[state.controlled];
    for (const p of state.players) {
      const team = TEAMS[p.team];
      context.fillStyle = PALETTE.shadow;
      context.beginPath();
      context.ellipse(p.x + 2, p.y + 5, PLAYER.radius, 5, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = team.shirt;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.trim;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
      context.stroke();
      text(String(p.num), p.x, p.y + 5, 13, '#ffffff', 'center', '700');
      if (p === controlled && screen === SCREEN_PLAY) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(p.x, p.y - PLAYER.radius - 14);
        context.lineTo(p.x - 6, p.y - PLAYER.radius - 23);
        context.lineTo(p.x + 6, p.y - PLAYER.radius - 23);
        context.closePath();
        context.fill();
        if (p.stamina < 99) {
          const w = 40;
          const frac = clamp(p.stamina / 100, 0, 1);
          context.fillStyle = 'rgba(0,0,0,0.45)';
          context.fillRect(p.x - w / 2, p.y + PLAYER.radius + 7, w, 5);
          context.fillStyle = frac < 0.3 ? PALETTE.staminaLow : PALETTE.stamina;
          context.fillRect(p.x - w / 2, p.y + PLAYER.radius + 7, w * frac, 5);
        }
      }
    }
    // Shot-power bar over the carrier while Space is held.
    if (state.charging && state.ball.owner) {
      const o = state.ball.owner;
      const w = 56;
      const frac = clamp(state.charge, 0, 1);
      context.fillStyle = 'rgba(0,0,0,0.5)';
      roundRect(o.x - w / 2, o.y - PLAYER.radius - 34, w, 9, 4);
      context.fill();
      context.fillStyle = frac > 0.75 ? '#ff7b72' : PALETTE.gold;
      roundRect(o.x - w / 2 + 1, o.y - PLAYER.radius - 33, (w - 2) * frac, 7, 3);
      context.fill();
    }
  }

  function drawScoreboard(state, view) {
    const cx = FIELD.width / 2;
    const pillW = 470;
    const pillH = 52;
    const x0 = cx - pillW / 2;
    context.fillStyle = 'rgba(8, 20, 12, 0.82)';
    roundRect(x0, 18, pillW, pillH, 12);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 1;
    roundRect(x0, 18, pillW, pillH, 12);
    context.stroke();
    context.textBaseline = 'middle';
    text('FOX', x0 + 24, 45, 22, TEAMS[0].trim, 'left', '800');
    text(String(state.score[0]), x0 + 98, 45, 30, '#ffffff', 'center', '800');
    text(clockText(state.elapsed), cx, 45, 24, '#ffffff', 'center', '700');
    text(String(state.score[1]), x0 + pillW - 98, 45, 30, '#ffffff', 'center', '800');
    text('HER', x0 + pillW - 24, 45, 22, TEAMS[1].trim, 'right', '800');
    // Difficulty chip, top right.
    const label = DIFFICULTY[view.diffIndex].label.toUpperCase();
    context.fillStyle = 'rgba(8, 20, 12, 0.82)';
    roundRect(FIELD.width - 178, 18, 154, 52, 12);
    context.fill();
    text(label, FIELD.width - 101, 45, 20, PALETTE.gold, 'center', '800');
    if (view.muted) {
      text('SOUND OFF', FIELD.width - 196, 45, 16, PALETTE.muted, 'right', '700');
    }
    context.textBaseline = 'alphabetic';
  }

  function drawGoalBanner(state) {
    if (!state.banner) return;
    const team = TEAMS[state.banner.team];
    const pulse = 1 + Math.sin((1.8 - state.banner.t) * 10) * 0.03;
    context.save();
    context.translate(FIELD.width / 2, 250);
    context.scale(pulse, pulse);
    context.textBaseline = 'middle';
    text('GOAL!', 0, 0, 96, PALETTE.gold, 'center', '900');
    context.restore();
    context.textBaseline = 'middle';
    text(`${team.name} score — ${state.score[0]} : ${state.score[1]}`, FIELD.width / 2, 322, 30, '#ffffff', 'center', '700');
    context.textBaseline = 'alphabetic';
  }

  function drawPanel(x, y, w, h, edge) {
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 18);
    context.fill();
    context.strokeStyle = edge || PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, h, 18);
    context.stroke();
  }

  function drawTitle(state, view) {
    context.fillStyle = 'rgba(6, 18, 10, 0.62)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('POCKET CUP', FIELD.width / 2, 178, 88, '#ffffff', 'center', '900');
    text('Ember Foxes  vs  Azure Herons  ·  5 v 5  ·  2 minutes', FIELD.width / 2, 226, 26, PALETTE.gold, 'center', '700');
    text('Pick a difficulty — 1 / 2 / 3, arrow keys, or click a box:', FIELD.width / 2, 396, 22, PALETTE.muted, 'center');
    for (let i = 0; i < DIFFICULTY.length; i += 1) {
      const r = diffBoxRect(i);
      const selected = i === view.diffIndex;
      context.fillStyle = selected ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.07)';
      roundRect(r.x, r.y, r.w, r.h, 12);
      context.fill();
      context.strokeStyle = selected ? PALETTE.gold : 'rgba(255,255,255,0.35)';
      context.lineWidth = selected ? 3 : 1.5;
      roundRect(r.x, r.y, r.w, r.h, 12);
      context.stroke();
      context.textBaseline = 'middle';
      text(`${i + 1} · ${DIFFICULTY[i].label}`, r.x + r.w / 2, r.y + 30, 24, selected ? PALETTE.gold : '#ffffff', 'center', '800');
      text(selected ? 'selected' : '', r.x + r.w / 2, r.y + 58, 15, PALETTE.gold, 'center', '700');
      context.textBaseline = 'alphabetic';
    }
    text(DIFFICULTY[view.diffIndex].blurb, FIELD.width / 2, 540, 21, PALETTE.text, 'center');
    text('Move WASD / arrows · Space shoot (hold for power) or tackle · X pass · Click pass · Shift sprint · C switch · P pause · M sound',
      FIELD.width / 2, 586, 18, PALETTE.muted, 'center');
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) text('Press SPACE or click to kick off', FIELD.width / 2, 636, 24, PALETTE.gold, 'center', '800');
  }

  function drawPaused() {
    context.fillStyle = 'rgba(6, 18, 10, 0.66)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawPanel(FIELD.width / 2 - 260, 250, 520, 200, PALETTE.panelEdge);
    text('PAUSED', FIELD.width / 2, 330, 52, '#ffffff', 'center', '900');
    text('The Cup waits for you.', FIELD.width / 2, 382, 22, PALETTE.muted, 'center');
    text('Press P to resume', FIELD.width / 2, 420, 22, PALETTE.gold, 'center', '700');
  }

  function drawOver(state, view) {
    context.fillStyle = 'rgba(6, 18, 10, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 560;
    const h = 260 + state.goals.length * 34;
    const x0 = FIELD.width / 2 - w / 2;
    const y0 = (FIELD.height - h) / 2;
    drawPanel(x0, y0, w, h, PALETTE.panelEdge);
    text('FULL TIME', FIELD.width / 2, y0 + 72, 52, '#ffffff', 'center', '900');
    text(`${TEAMS[0].short} ${state.score[0]}  –  ${state.score[1]} ${TEAMS[1].short}`, FIELD.width / 2, y0 + 128, 34, PALETTE.gold, 'center', '800');
    text(`Difficulty: ${DIFFICULTY[view.diffIndex].label}`, FIELD.width / 2, y0 + 164, 20, PALETTE.muted, 'center');
    if (state.goals.length === 0) {
      text('No goals — a goalless Cup tie.', FIELD.width / 2, y0 + 206, 20, PALETTE.muted, 'center');
    }
    for (let i = 0; i < state.goals.length; i += 1) {
      const g = state.goals[i];
      const minute = Math.floor(g.second / 60) + 1;
      text(`${minute}'  ${TEAMS[g.team].name}  ·  #${g.num}`, FIELD.width / 2, y0 + 206 + i * 34, 20, '#ffffff', 'center');
    }
    text('Press SPACE to play again', FIELD.width / 2, y0 + h - 28, 22, PALETTE.gold, 'center', '700');
  }

  function draw(state, screen, view) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawPitch();
    drawPlayers(state, screen);
    drawBall(state);
    if (screen === SCREEN_TITLE) {
      drawScoreboard(state, view);
      drawTitle(state, view);
      return;
    }
    drawScoreboard(state, view);
    drawGoalBanner(state);
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, view);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
