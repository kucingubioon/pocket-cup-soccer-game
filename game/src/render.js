// Pocket Cup — all canvas painting. No images, no fonts over the network:
// flat colours, system type, and the crowd from the world's seeded dots.
import {
  AWAY, BALL_RADIUS, DIFF_BOXES, DIFFICULTIES, DIFFICULTY_ORDER, GOAL_DEPTH, GOAL_MOUTH, HOME, MATCH_SECONDS, PITCH,
  PLAYER_RADIUS, TEAMS, VIEW,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtClock(secondsLeft) {
  const elapsed = Math.max(0, MATCH_SECONDS - secondsLeft);
  const m = Math.floor(elapsed / 60);
  const s = Math.floor(elapsed % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = VIEW.width; const H = VIEW.height;
  const cy = PITCH.y + PITCH.height / 2;

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStands(state) {
    ctx.fillStyle = '#12351f';
    ctx.fillRect(0, 0, W, H);
    // Top and bottom stands, packed with the seeded crowd.
    for (const band of [{ y0: 10, y1: 106 }, { y0: 650, y1: 712 }]) {
      ctx.fillStyle = '#1d4a2c';
      ctx.fillRect(8, band.y0, W - 16, band.y1 - band.y0);
      for (const dot of state.seedCrowd) {
        ctx.fillStyle = dot.c;
        const x = 16 + dot.x * (W - 32);
        const y = band.y0 + 8 + dot.y * (band.y1 - band.y0 - 16);
        ctx.fillRect(x, y, 4, 4);
      }
    }
  }

  function drawPitch() {
    // Mow stripes.
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 ? '#2f9e4f' : '#2a8f47';
      ctx.fillRect(PITCH.x + (i * PITCH.width) / 12, PITCH.y, PITCH.width / 12, PITCH.height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line, centre circle and spot.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, cy, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const left of [true, false]) {
      const x0 = left ? PITCH.x : PITCH.x + PITCH.width - 168;
      ctx.strokeRect(x0, cy - 150, 168, 300);
      const x1 = left ? PITCH.x : PITCH.x + PITCH.width - 66;
      ctx.strokeRect(x1, cy - 92, 66, 184);
      // Penalty spot and arc.
      ctx.beginPath();
      ctx.arc(left ? PITCH.x + 118 : PITCH.x + PITCH.width - 118, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(left ? PITCH.x + 118 : PITCH.x + PITCH.width - 118, cy, 58,
        left ? -0.9 : Math.PI - 0.9, left ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy2, a0] of [
      [PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2], [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
    ]) {
      ctx.beginPath(); ctx.arc(cx, cy2, 16, a0, a0 + Math.PI / 2); ctx.stroke();
    }
  }

  function drawGoals() {
    for (const left of [true, false]) {
      const gx = left ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.width;
      const gy = cy - GOAL_MOUTH / 2;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(gx, gy, GOAL_DEPTH, GOAL_MOUTH);
      ctx.strokeStyle = '#c9c9c9'; ctx.lineWidth = 1;
      for (let x = gx + 6; x < gx + GOAL_DEPTH; x += 8) {
        ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, gy + GOAL_MOUTH); ctx.stroke();
      }
      for (let y = gy + 8; y < gy + GOAL_MOUTH; y += 10) {
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + GOAL_DEPTH, y); ctx.stroke();
      }
      // Posts.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(left ? PITCH.x - 4 : PITCH.x + PITCH.width - 2, gy - 4, 6, 8);
      ctx.fillRect(left ? PITCH.x - 4 : PITCH.x + PITCH.width - 2, gy + GOAL_MOUTH - 4, 6, 8);
    }
  }

  function drawPlayer(p, controlled) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled marker.
    if (controlled) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 16);
      ctx.lineTo(p.x - 7, p.y - PLAYER_RADIUS - 26);
      ctx.lineTo(p.x + 7, p.y - PLAYER_RADIUS - 26);
      ctx.closePath(); ctx.fill();
      // Stamina bar.
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(p.x - 18, p.y + PLAYER_RADIUS + 6, 36, 5);
      ctx.fillStyle = p.stamina > 30 ? '#7fd4ff' : '#ffb020';
      ctx.fillRect(p.x - 18, p.y + PLAYER_RADIUS + 6, 36 * (p.stamina / 100), 5);
    }
    // Body: shirt circle, trim ring, number.
    ctx.fillStyle = team.shirt;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.trim; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_RADIUS - 2, 0, Math.PI * 2); ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = team.trim; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.face) * (PLAYER_RADIUS - 6), p.y + Math.sin(p.face) * (PLAYER_RADIUS - 6));
    ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER_RADIUS + 3), p.y + Math.sin(p.face) * (PLAYER_RADIUS + 3));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
  }

  function drawBall(ball) {
    const speed = Math.hypot(ball.vx, ball.vy);
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 4, ball.y + BALL_RADIUS + 2, BALL_RADIUS + 2, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (speed > 420) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
      ctx.lineTo(ball.x, ball.y);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(ball.x, ball.y, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ball.x - 5, ball.y - 4, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ball.x + 5, ball.y - 3, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ball.x + 4, ball.y + 5, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ball.x - 5, ball.y + 4, 1.8, 0, Math.PI * 2); ctx.fill();
  }

  function drawHUD(state) {
    // Top scoreboard bar: label | FOX chip | score | HER chip | clock.
    ctx.fillStyle = 'rgba(9,26,16,0.92)';
    roundRect(W / 2 - 330, 14, 660, 56, 10);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('POCKET CUP', W / 2 - 314, 42);
    ctx.fillStyle = TEAMS[HOME].shirt;
    ctx.fillRect(W / 2 - 196, 26, 34, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FOX', W / 2 - 179, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText(`${state.score[HOME]}  –  ${state.score[AWAY]}`, W / 2 - 8, 43);
    ctx.fillStyle = TEAMS[AWAY].shirt;
    ctx.fillRect(W / 2 + 92, 26, 34, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText('HER', W / 2 + 109, 42);
    // Clock chip.
    ctx.fillStyle = '#0d2b52';
    roundRect(W / 2 + 158, 20, 92, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText(fmtClock(state.clock), W / 2 + 204, 43);
    // Bottom hints on a dark strip so the crowd never eats the text.
    ctx.fillStyle = 'rgba(9,26,16,0.85)';
    ctx.fillRect(0, 694, W, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '12px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD move · Space shoot / tackle · X pass · Shift sprint · Click pass · P pause · M sound', 48, 707);
    ctx.textAlign = 'right';
    ctx.fillText(`You: Ember Foxes · ${DIFFICULTIES[state.difficulty].label}`, W - 48, 707);
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalTeam];
    ctx.fillStyle = 'rgba(9,26,16,0.55)';
    ctx.fillRect(0, 250, W, 150);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.fillText('GOAL!', W / 2, 310);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText(`${team.name} score — ${state.score[HOME]} : ${state.score[AWAY]}`, W / 2, 368);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(9,26,16,0.88)';
    roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
    roundRect(x, y, w, h, 14);
    ctx.stroke();
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(9,26,16,0.72)';
    ctx.fillRect(0, 0, W, H);
    panel(W / 2 - 380, 130, 760, 470);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 72px Arial, sans-serif';
    ctx.fillText('POCKET CUP', W / 2, 205);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText('Ember Foxes  vs  Azure Herons', W / 2, 262);
    ctx.font = '17px Arial, sans-serif';
    ctx.fillStyle = '#cfe8d4';
    ctx.fillText('Five-a-side, two minutes, one cup. Outscore the Herons before the whistle.', W / 2, 300);
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#7fd4ff';
    ctx.fillText('Press Enter or click to kick off', W / 2, 348);
    ctx.font = '16px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('WASD / arrows — move     Space — shoot (hold to power up) or tackle', W / 2, 396);
    ctx.fillText('X — pass     Shift — sprint     Click — pass toward the click     C — switch player', W / 2, 422);
    ctx.fillText('P — pause     M — sound on/off', W / 2, 448);
    // Difficulty select: three boxes, the picked one filled gold.
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText('DIFFICULTY  —  press 1 / 2 / 3, arrows, or click', W / 2, 478);
    for (const box of DIFF_BOXES) {
      const picked = state.difficulty === box.key;
      ctx.fillStyle = picked ? '#ffd166' : 'rgba(255,255,255,0.10)';
      roundRect(box.x, box.y, box.w, box.h, 8);
      ctx.fill();
      ctx.strokeStyle = picked ? '#ffd166' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      roundRect(box.x, box.y, box.w, box.h, 8);
      ctx.stroke();
      ctx.fillStyle = picked ? '#0a1f12' : '#ffffff';
      ctx.font = 'bold 17px Arial, sans-serif';
      ctx.fillText(`${DIFFICULTY_ORDER.indexOf(box.key) + 1} · ${DIFFICULTIES[box.key].label}`, box.x + box.w / 2, box.y + box.h / 2 + 1);
    }
    ctx.fillStyle = '#cfe8d4';
    ctx.font = '15px Arial, sans-serif';
    ctx.fillText(DIFFICULTIES[state.difficulty].blurb, W / 2, 548);
    if (best) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 17px Arial, sans-serif';
      ctx.fillText(`Best Foxes result: ${best}`, W / 2, 578);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(9,26,16,0.66)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px Arial, sans-serif';
    ctx.fillText('PAUSED', W / 2, 330);
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText('Press P or Enter to play on', W / 2, 388);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(9,26,16,0.78)';
    ctx.fillRect(0, 0, W, H);
    panel(W / 2 - 380, 140, 760, 420);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const homeWon = state.score[HOME] > state.score[AWAY];
    const draw = state.score[HOME] === state.score[AWAY];
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 54px Arial, sans-serif';
    ctx.fillText(draw ? 'FULL TIME — DRAW' : homeWon ? 'FULL TIME — FOXES WIN!' : 'FULL TIME — HERONS WIN', W / 2, 205);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillText(`${TEAMS[HOME].short}  ${state.score[HOME]}  –  ${state.score[AWAY]}  ${TEAMS[AWAY].short}`, W / 2, 288);
    ctx.font = '17px Arial, sans-serif';
    ctx.fillStyle = '#7fd4ff';
    ctx.fillText(`Difficulty: ${DIFFICULTIES[state.difficulty].label} — ${DIFFICULTIES[state.difficulty].blurb}`, W / 2, 324);
    ctx.font = '18px Arial, sans-serif';
    ctx.fillStyle = '#cfe8d4';
    if (state.goalLog.length === 0) {
      ctx.fillText('No goals — a goalless stalemate under the lights.', W / 2, 350);
    } else {
      state.goalLog.forEach((g, i) => {
        const at = `${String(Math.floor(g.at / 60)).padStart(2, '0')}:${String(g.at % 60).padStart(2, '0')}`;
        ctx.fillText(`${at}  —  ${TEAMS[g.team].name}`, W / 2, 348 + i * 26);
      });
    }
    ctx.fillStyle = '#7fd4ff';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('Press Enter for a rematch', W / 2, 500);
    if (best) {
      ctx.fillStyle = '#ffd166';
      ctx.font = '17px Arial, sans-serif';
      ctx.fillText(`Best Foxes result: ${best}`, W / 2, 528);
    }
  }

  function draw(state, screen, best) {
    drawStands(state);
    drawPitch();
    drawGoals();
    // Players sorted so lower ones paint over higher ones.
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      const isControlled = screen === SCREEN_PLAY && p.team === HOME && p.index === state.controlled;
      drawPlayer(p, isControlled);
    }
    drawBall(state.ball);
    drawHUD(state);
    if (state.phase === 'goal' && screen === SCREEN_PLAY) drawGoalBanner(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw };
}
