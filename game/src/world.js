// Pocket Cup — match simulation: players, ball, goals, clock, AI.
// The world is pure logic; render.js only paints `state`.
import {
  AWAY, BALL_FRICTION, BALL_RADIUS, DIFFICULTIES, FORMATION, GOAL_DEPTH, GOAL_MOUTH,
  GOAL_PAUSE, HOME, KICK_COOLDOWN, MATCH_SECONDS, PASS_SPEED, PITCH,
  PLAYER_RADIUS, PLAYER_SPEED, SHOOT_SPEED, SPRINT_SPEED, STAMINA_MAX,
  TACKLE_COOLDOWN, TACKLE_RANGE, TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;
export const EVENT_WHISTLE = 16;

const TAU = Math.PI * 2;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

export function goalCenter(team) {
  // The goal `team` defends: HOME defends the left goal, AWAY the right.
  const x = team === HOME ? PITCH.x : PITCH.x + PITCH.width;
  return { x, y: PITCH.y + PITCH.height / 2 };
}
export function attackGoal(team) {
  return goalCenter(team === HOME ? AWAY : HOME);
}

function formationSpot(team, role, index) {
  const f = FORMATION[index];
  const fx = team === HOME ? f.x : 1 - f.x;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + f.y * PITCH.height,
    role: f.role,
    num: f.num,
  };
}

function makePlayer(team, index) {
  const spot = formationSpot(team, index, index);
  return {
    team, index, role: spot.role, num: spot.num,
    x: spot.x, y: spot.y, vx: 0, vy: 0,
    face: team === HOME ? 0 : Math.PI, // facing the goal they attack
    stamina: STAMINA_MAX, kickCd: 0, tackleCd: 0, tackleTimer: 0,
    homeX: spot.x, homeY: spot.y,
  };
}

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, free: true, owner: -1, lastTouch: HOME, noTakeIdx: -1, noTakeT: 0 },
    score: [0, 0],
    clock: MATCH_SECONDS, // seconds left
    phase: 'play', // 'play' | 'goal' | 'over'
    goalTimer: 0,
    goalTeam: -1,
    goalLog: [], // { team, at } — `at` is the match second the goal fell
    controlled: 4, // index into the HOME players; the one the human moves
    kickoffTeam: HOME,
    seedCrowd: [],
    difficulty: 'normal', // 'easy' | 'normal' | 'hard'; picked on the title screen
  };
  for (let i = 0; i < 5; i += 1) {
    state.players.push(makePlayer(HOME, i));
    state.players.push(makePlayer(AWAY, i));
  }
  // Fixed crowd colours so every render of a seed looks the same.
  for (let i = 0; i < 420; i += 1) {
    state.seedCrowd.push({
      x: random(), y: random(),
      c: ['#e8492f', '#ffd166', '#1f6fd6', '#f4ead8', '#7fd4ff', '#ff8fa3'][Math.floor(random() * 6)],
    });
  }

  function resetPositions(kickoffTeam) {
    for (const p of state.players) {
      const spot = formationSpot(p.team, p.index, p.index);
      p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0;
      p.face = p.team === HOME ? 0 : Math.PI;
      p.kickCd = 0; p.tackleCd = 0; p.tackleTimer = 0;
    }
    // Kickoff team lines up around the centre; the other side holds its half.
    const fw = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    const mf = state.players.find((p) => p.team === kickoffTeam && p.role === 'MF');
    fw.x = PITCH.x + PITCH.width / 2 - (kickoffTeam === HOME ? 26 : -26);
    fw.y = PITCH.y + PITCH.height / 2;
    mf.x = PITCH.x + PITCH.width / 2 - (kickoffTeam === HOME ? 70 : -70);
    mf.y = PITCH.y + PITCH.height / 2 + 40;
    state.ball.x = PITCH.x + PITCH.width / 2;
    state.ball.y = PITCH.y + PITCH.height / 2;
    state.ball.vx = 0; state.ball.vy = 0;
    state.ball.free = false; state.ball.owner = state.players.indexOf(fw);
    state.ball.lastTouch = kickoffTeam;
    state.kickoffTeam = kickoffTeam;
    state.controlled = 4; // HOME forward
  }

  function setDifficulty(name) {
    if (DIFFICULTIES[name]) state.difficulty = name;
  }

  function reset() {
    state.score = [0, 0];
    state.clock = MATCH_SECONDS;
    state.phase = 'play';
    state.goalTimer = 0;
    state.goalTeam = -1;
    state.goalLog = [];
    resetPositions(HOME);
  }

  function ownerPlayer() {
    return state.ball.owner >= 0 ? state.players[state.ball.owner] : null;
  }

  function nearestToBall(team) {
    let best = null; let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== team) continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  // Move a player toward (tx, ty) at `speed`, with soft separation from others.
  function steer(p, tx, ty, speed, dt) {
    const dx = tx - p.x; const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      p.vx = (dx / d) * speed; p.vy = (dy / d) * speed;
      p.face = Math.atan2(dy, dx);
    } else { p.vx = 0; p.vy = 0; }
    p.x += p.vx * dt; p.y += p.vy * dt;
  }

  function keepInPitch(p) {
    p.x = clamp(p.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.width - PLAYER_RADIUS);
    p.y = clamp(p.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.height - PLAYER_RADIUS);
  }

  function separatePlayers() {
    const ps = state.players;
    for (let i = 0; i < ps.length; i += 1) {
      for (let j = i + 1; j < ps.length; j += 1) {
        const a = ps[i]; const b = ps[j];
        const dx = b.x - a.x; const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER_RADIUS * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d; const ny = dy / d;
          // A sideways nudge as well as the head-on push: without it a
          // carrier and a chaser lock nose-to-nose and neither can move.
          const side = (i % 2 === 0 ? 1 : -1) * push * 0.7;
          a.x -= nx * push - ny * side; a.y -= ny * push + nx * side;
          b.x += nx * push - ny * side; b.y += ny * push + nx * side;
        }
      }
    }
  }

  function kickBall(from, tx, ty, speed) {
    const dx = tx - state.ball.x; const dy = ty - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.free = true; state.ball.owner = -1;
    state.ball.lastTouch = from.team;
    from.kickCd = KICK_COOLDOWN;
  }

  function shoot(p, power) {
    const goal = attackGoal(p.team);
    const cy = PITCH.y + PITCH.height / 2;
    // Aim at the far corner from the keeper: shots at the middle get saved.
    const gk = state.players.find((q) => q.team !== p.team && q.role === 'GK');
    const farSide = gk && gk.y > cy ? -1 : 1;
    const aimY = cy + farSide * (GOAL_MOUTH / 2 - 18);
    kickBall(p, goal.x, aimY, SHOOT_SPEED * power);
  }

  function pass(p, dirX, dirY) {
    // Best teammate: most aligned with the wanted direction, not the passer.
    let best = null; let bestScore = -Infinity;
    for (const q of state.players) {
      if (q.team !== p.team || q === p) continue;
      const dx = q.x - p.x; const dy = q.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const align = (dx * dirX + dy * dirY) / d;
      const score = align * 2 - d / 900;
      if (score > bestScore) { bestScore = score; best = q; }
    }
    if (!best) return;
    kickBall(p, best.x + best.vx * 0.25, best.y + best.vy * 0.25, PASS_SPEED);
  }

  function tackle(p) {
    if (p.tackleCd > 0 || p.tackleTimer > 0) return;
    p.tackleCd = TACKLE_COOLDOWN;
    p.tackleTimer = 0.28;
    const dx = state.ball.x - p.x; const dy = state.ball.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    p.vx = (dx / d) * 430; p.vy = (dy / d) * 430;
  }

  // One AI decision for player `p`. `hasBall` is the team that owns the ball.
  function aiMove(p, dt, hasBall) {
    const ball = state.ball;
    const diff = DIFFICULTIES[state.difficulty];
    const myGoal = goalCenter(p.team);
    const theirGoal = attackGoal(p.team);
    const owner = ownerPlayer();
    const ballDist = dist(p.x, p.y, ball.x, ball.y);

    if (p.role === 'GK') {
      const gx = myGoal.x + (p.team === HOME ? 26 : -26);
      const gy = clamp(ball.y, PITCH.y + PITCH.height / 2 - GOAL_MOUTH / 2 - 30,
        PITCH.y + PITCH.height / 2 + GOAL_MOUTH / 2 + 30);
      if (ball.free && ballDist < 130 && Math.abs(ball.x - myGoal.x) < 190) {
        // Rush out and clear it upfield.
        steer(p, ball.x, ball.y, SPRINT_SPEED * diff.aiSpeed, dt);
        if (ballDist < PLAYER_RADIUS + BALL_RADIUS + 4) {
          kickBall(p, PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, PASS_SPEED);
          return EVENT_KICK;
        }
      } else {
        steer(p, gx, gy, PLAYER_SPEED * 0.8, dt);
      }
      return 0;
    }

    const iOwnIt = owner === p;
    if (iOwnIt) {
      // Carry it toward goal; shoot in range, pass only when truly closed down.
      const goalDist = dist(p.x, p.y, theirGoal.x, theirGoal.y);
      const nearestFoe = nearestToBall(p.team === HOME ? AWAY : HOME);
      const pressure = nearestFoe ? dist(p.x, p.y, nearestFoe.x, nearestFoe.y) : 999;
      if (goalDist < 380 * diff.shootRange && pressure > 48) {
        shoot(p, 0.85 + (380 - goalDist) / 900);
        return EVENT_KICK;
      }
      if (pressure < 30) {
        pass(p, Math.cos(p.face), Math.sin(p.face));
        return EVENT_KICK;
      }
      const tx = theirGoal.x + (p.team === HOME ? -60 : 60);
      let ty = PITCH.y + PITCH.height / 2 + (p.y - (PITCH.y + PITCH.height / 2)) * 0.4;
      // Closed down: sidestep around the defender instead of running into them.
      if (pressure < 130) ty += (p.index % 2 === 0 ? 110 : -110);
      steer(p, tx, ty, SPRINT_SPEED * diff.aiSpeed, dt);
      return 0;
    }

    if (hasBall === p.team) {
      // Support: push up into space, shifted toward the ball.
      const shift = (ball.x - (PITCH.x + PITCH.width / 2)) * 0.28 * (p.team === HOME ? 1 : -1);
      const spot = formationSpot(p.team, p.index, p.index);
      steer(p, clamp(spot.x + shift, PITCH.x + 40, PITCH.x + PITCH.width - 40),
        spot.y + (ball.y - spot.y) * 0.25, PLAYER_SPEED * 0.85, dt);
      return 0;
    }

    // Defending: the nearest outfield player chases; the rest hold shape.
    const chaser = nearestToBall(p.team);
    // Never let the keeper count as chaser (handled above); pick nearest non-GK.
    let chase = chaser;
    if (chase && chase.role === 'GK') {
      let best = null; let bestD = Infinity;
      for (const q of state.players) {
        if (q.team !== p.team || q.role === 'GK') continue;
        const d = dist(q.x, q.y, ball.x, ball.y);
        if (d < bestD) { bestD = d; best = q; }
      }
      chase = best;
    }
    if (chase === p) {
      steer(p, ball.x, ball.y, SPRINT_SPEED * 0.88 * diff.aiSpeed, dt);
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const dispossessed = ball.noTakeT > 0 && state.players.indexOf(p) === ball.noTakeIdx;
      if (ball.free && !dispossessed && ballSpeed < 380 && ballDist < PLAYER_RADIUS + BALL_RADIUS + 6) {
        // Loose ball, slow enough to control: take it. A hard shot flies
        // past — catching one bare-handed would be a goalkeeper's job.
        state.ball.free = false; state.ball.owner = state.players.indexOf(p);
      } else if (!ball.free && owner && owner.team !== p.team && ballDist < TACKLE_RANGE) {
        tackle(p);
      }
    } else {
      const spot = formationSpot(p.team, p.index, p.index);
      const shift = (ball.x - (PITCH.x + PITCH.width / 2)) * 0.2 * (p.team === HOME ? 1 : -1);
      steer(p, clamp(spot.x + shift, PITCH.x + 40, PITCH.x + PITCH.width - 40),
        spot.y + (ball.y - spot.y) * 0.2, PLAYER_SPEED * 0.8, dt);
    }
    return 0;
  }

  function moveBall(dt) {
    const ball = state.ball;
    if (!ball.free) {
      const owner = ownerPlayer();
      if (!owner) { ball.free = true; return; }
      // Dribble: the ball rides just ahead of its owner.
      const ahead = PLAYER_RADIUS + BALL_RADIUS - 2;
      ball.x = owner.x + Math.cos(owner.face) * ahead;
      ball.y = owner.y + Math.sin(owner.face) * ahead;
      ball.vx = owner.vx; ball.vy = owner.vy;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-BALL_FRICTION * dt);
    ball.vx *= damp; ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 12) { ball.vx = 0; ball.vy = 0; }

    const cy = PITCH.y + PITCH.height / 2;
    const inMouth = Math.abs(ball.y - cy) < GOAL_MOUTH / 2;
    // Top / bottom walls always bounce.
    if (ball.y < PITCH.y + BALL_RADIUS) { ball.y = PITCH.y + BALL_RADIUS; ball.vy = Math.abs(ball.vy) * 0.7; }
    if (ball.y > PITCH.y + PITCH.height - BALL_RADIUS) { ball.y = PITCH.y + PITCH.height - BALL_RADIUS; ball.vy = -Math.abs(ball.vy) * 0.7; }
    // End lines bounce outside the mouth; inside it the goal check runs first.
    if (ball.x < PITCH.x + BALL_RADIUS && !inMouth) { ball.x = PITCH.x + BALL_RADIUS; ball.vx = Math.abs(ball.vx) * 0.7; }
    if (ball.x > PITCH.x + PITCH.width - BALL_RADIUS && !inMouth) { ball.x = PITCH.x + PITCH.width - BALL_RADIUS; ball.vx = -Math.abs(ball.vx) * 0.7; }
  }

  function checkGoal() {
    const ball = state.ball;
    const cy = PITCH.y + PITCH.height / 2;
    const inMouth = Math.abs(ball.y - cy) < GOAL_MOUTH / 2;
    if (!inMouth) return 0;
    // A free ball has to travel into the net; a dribbled ball counts at the line.
    const depth = ball.free ? GOAL_DEPTH : 4;
    if (ball.x < PITCH.x - depth) {
      state.score[AWAY] += 1;
      return finishGoal(AWAY);
    }
    if (ball.x > PITCH.x + PITCH.width + depth) {
      state.score[HOME] += 1;
      return finishGoal(HOME);
    }
    return 0;
  }

  function finishGoal(team) {
    state.phase = 'goal';
    state.goalTimer = GOAL_PAUSE;
    state.goalTeam = team;
    state.goalLog.push({ team, at: Math.round(MATCH_SECONDS - state.clock) });
    state.ball.vx = 0; state.ball.vy = 0;
    return EVENT_GOAL;
  }

  function pickups(dt) {
    const ball = state.ball;
    if (!ball.free) return 0;
    if (ball.noTakeT > 0) ball.noTakeT -= dt;
    const speed = Math.hypot(ball.vx, ball.vy);
    for (const p of state.players) {
      if (ball.noTakeT > 0 && state.players.indexOf(p) === ball.noTakeIdx) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d > PLAYER_RADIUS + BALL_RADIUS + 4) continue;
      if (speed > 380) {
        // A hard shot deflects off the player (keeper saves included).
        const nx = (ball.x - p.x) / (d || 1); const ny = (ball.y - p.y) / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny;
          ball.vx *= 0.75; ball.vy *= 0.75;
          return EVENT_SAVE;
        }
        continue;
      }
      ball.free = false;
      ball.owner = state.players.indexOf(p);
      ball.lastTouch = p.team;
      if (p.team === HOME) state.controlled = p.index;
      return 0;
    }
    return 0;
  }

  function stealCheck() {
    // A tackling player who reaches the carrier wins the ball loose: it pops
    // away from the tackler, and the dispossessed player cannot just retake
    // it on the spot for half a second.
    for (const p of state.players) {
      if (p.tackleTimer <= 0) continue;
      const owner = ownerPlayer();
      if (!owner || owner.team === p.team) continue;
      if (dist(p.x, p.y, owner.x, owner.y) < TACKLE_RANGE + 6) {
        const dx = state.ball.x - p.x; const dy = state.ball.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        state.ball.free = true;
        state.ball.owner = -1;
        state.ball.vx = (dx / d) * 320;
        state.ball.vy = (dy / d) * 320;
        state.ball.lastTouch = p.team;
        state.ball.noTakeIdx = state.players.indexOf(owner);
        state.ball.noTakeT = 0.5;
        p.tackleTimer = 0;
        return EVENT_KICK;
      }
    }
    return 0;
  }

  /**
   * Advance the match one fixed step.
   * `input` is { dx, dy, sprint, shoot (power 0..1.25, or 0), passDir, clickPass }
   * for the human's controlled player; in attract mode the human is AI too.
   */
  function step(dt, input, attract) {
    let events = 0;
    if (state.phase === 'over') return events;
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      // Players drift back toward their spots during the celebration.
      for (const p of state.players) {
        const spot = formationSpot(p.team, p.index, p.index);
        steer(p, spot.x, spot.y, PLAYER_SPEED * 0.5, dt);
        keepInPitch(p);
      }
      separatePlayers();
      if (state.goalTimer <= 0) {
        state.phase = 'play';
        resetPositions(state.goalTeam === HOME ? AWAY : HOME);
        events |= EVENT_WHISTLE;
      }
      return events;
    }

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return events | EVENT_OVER | EVENT_WHISTLE;
    }

    const owner = ownerPlayer();
    const hasBall = owner ? owner.team : (state.ball.free ? -1 : HOME);

    for (const p of state.players) {
      p.kickCd = Math.max(0, p.kickCd - dt);
      p.tackleCd = Math.max(0, p.tackleCd - dt);
      if (p.tackleTimer > 0) {
        p.tackleTimer -= dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        keepInPitch(p);
        continue;
      }
      const isControlled = !attract && p.team === HOME && p.index === state.controlled;
      if (isControlled) {
        const sprinting = input.sprint && p.stamina > 12;
        const speed = sprinting ? SPRINT_SPEED : PLAYER_SPEED;
        if (sprinting) p.stamina = Math.max(0, p.stamina - 26 * DIFFICULTIES[state.difficulty].staminaDrain * dt);
        else p.stamina = Math.min(STAMINA_MAX, p.stamina + 14 * dt);
        if (input.dx !== 0 || input.dy !== 0) {
          const d = Math.hypot(input.dx, input.dy);
          p.vx = (input.dx / d) * speed; p.vy = (input.dy / d) * speed;
          p.face = Math.atan2(input.dy, input.dx);
          p.x += p.vx * dt; p.y += p.vy * dt;
        } else { p.vx = 0; p.vy = 0; }
        keepInPitch(p);
        if (p.kickCd <= 0) {
          if (owner === p && input.shoot > 0) { shoot(p, input.shoot); events |= EVENT_KICK; }
          else if (owner === p && input.pass) {
            pass(p, input.pass.x, input.pass.y); events |= EVENT_KICK;
          } else if (owner === p && input.clickPass) {
            pass(p, input.clickPass.x - p.x, input.clickPass.y - p.y); events |= EVENT_KICK;
          } else if (owner !== p && input.shoot > 0) { tackle(p); }
        }
      } else {
        p.stamina = Math.min(STAMINA_MAX, p.stamina + 10 * dt);
        events |= aiMove(p, dt, hasBall);
        keepInPitch(p);
      }
    }

    separatePlayers();
    moveBall(dt);
    events |= pickups(dt);
    events |= stealCheck();
    events |= checkGoal();
    // Auto-switch: when the Foxes do not have the ball, the human runs the
    // nearest outfield Fox to it (the keeper always stays AI).
    if (!attract && state.phase === 'play') {
      const o = ownerPlayer();
      if (!o || o.team !== HOME) {
        let best = null; let bestD = Infinity;
        for (const p of state.players) {
          if (p.team !== HOME || p.role === 'GK') continue;
          const d = dist(p.x, p.y, state.ball.x, state.ball.y);
          if (d < bestD) { bestD = d; best = p; }
        }
        if (best) state.controlled = best.index;
      }
    }
    return events;
  }

  reset();
  return {
    state, reset, resetPositions, step, setDifficulty,
    shoot, pass, tackle,
    goalCenter, attackGoal,
    ownerPlayer, nearestToBall,
  };
}

export { TAU };
