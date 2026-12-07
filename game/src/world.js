// Pocket Cup — the match itself: players, ball, rules and AI. No drawing and no
// browser in here: step() advances one fixed step and returns what happened as bit
// flags, so the caller can play sounds and change screens without the world
// knowing about either. The human plays the Ember Foxes (team 0); the Azure
// Herons (team 1) are always AI, and so are the Foxes the human is not driving.
import {
  BALL,
  DIFFICULTY,
  FORMATION,
  GOAL,
  GOAL_BANNER_SECONDS,
  GOAL_CY,
  MATCH_SECONDS,
  PITCH,
  PLAYER,
  ROLE_NUMBER,
  ROLE_SPEED,
  TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_TACKLE = 16;
export const EVENT_SAVE = 32;

const TAU = Math.PI * 2;

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
function norm(dx, dy) {
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let slot = 0; slot < FORMATION.length; slot += 1) {
      const spot = FORMATION[slot];
      players.push({
        team,
        slot,
        role: spot.role,
        num: ROLE_NUMBER[spot.role] + (spot.role === 'DF' && slot === 2 ? 1 : 0),
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        fx: 0, // Facing: unit vector, updated from motion.
        fy: team === 0 ? 1 : -1,
        speed: ROLE_SPEED[spot.role],
        stamina: PLAYER.staminaMax,
        tackleCd: 0,
        protect: 0, // Brief window after losing the ball: cannot be tackled back at once.
        shootCd: 0,
        passCd: 0,
        homeX: 0,
        homeY: 0,
      });
    }
  }

  const ball = { x: 0, y: 0, vx: 0, vy: 0, owner: null, target: null, loose: 0, lastTouch: null };
  const state = {
    players,
    ball,
    score: [0, 0],
    elapsed: 0,
    phase: 'play', // play | goal | over
    banner: null, // { team, t } while the GOAL banner is up.
    goals: [], // { team, second, num } in order, for the full-time screen.
    difficulty: 1,
    controlled: 4, // Index into players: the Foxes striker at kickoff.
    charge: 0, // Shot power 0..1 while Space is held with the ball.
    charging: false,
    auto: false, // True on the title screen and in screenshot scenes: AI drives everyone.
    kickoffTeam: 0,
    shotFlash: 0, // Frames since a shot was struck, for the renderer's trail.
  };

  function diff() {
    return DIFFICULTY[state.difficulty];
  }

  function placeTeams(kickoffTeam) {
    for (const p of players) {
      const spot = FORMATION[p.slot];
      const attackRight = TEAMS[p.team].attack === 1;
      const fx = attackRight ? spot.x : 1 - spot.x;
      p.homeX = PITCH.left + fx * (PITCH.right - PITCH.left);
      p.homeY = PITCH.top + spot.y * (PITCH.bottom - PITCH.top);
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.fx = TEAMS[p.team].attack;
      p.fy = 0;
      p.stamina = PLAYER.staminaMax;
      p.tackleCd = 0;
      p.protect = 0;
      p.shootCd = 0;
      p.passCd = 0;
    }
    // The kickoff striker stands on the centre spot with the ball.
    const striker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    striker.x = (PITCH.left + PITCH.right) / 2;
    striker.y = GOAL_CY;
    ball.x = striker.x;
    ball.y = striker.y;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = striker;
    ball.target = null;
    ball.loose = 0;
    state.controlled = players.indexOf(players.find((p) => p.team === 0 && p.role === 'FW'));
    state.charge = 0;
    state.charging = false;
  }

  function reset(difficultyIndex) {
    state.difficulty = difficultyIndex ?? 1;
    state.score = [0, 0];
    state.elapsed = 0;
    state.phase = 'play';
    state.banner = null;
    state.goals = [];
    state.kickoffTeam = 0;
    state.shotFlash = 0;
    placeTeams(0);
  }

  function goalLineX(team) {
    // The goal a team attacks: Foxes attack right, Herons attack left.
    return TEAMS[team].attack === 1 ? PITCH.right : PITCH.left;
  }

  function ownGoalX(team) {
    return TEAMS[team].attack === 1 ? PITCH.left : PITCH.right;
  }

  function teamHasBall(team) {
    return ball.owner !== null && ball.owner.team === team;
  }

  function nearestTo(team, x, y, skipGk) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team) continue;
      if (skipGk && p.role === 'GK') continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function goalTarget(team, fromX, fromY) {
    // Aim at the far corner from the keeper: the corner the keeper is furthest from.
    const gx = goalLineX(team);
    const keeper = players.find((p) => p.team !== team && p.role === 'GK');
    const farY = keeper.y < GOAL_CY ? GOAL_CY + GOAL.halfMouth - 16 : GOAL_CY - GOAL.halfMouth + 16;
    const spread = (random() - 0.5) * 22;
    return { x: gx, y: clamp(farY + spread, GOAL_CY - GOAL.halfMouth + 10, GOAL_CY + GOAL.halfMouth - 10) };
  }

  function shoot(player, power) {
    const aim = goalTarget(player.team, player.x, player.y);
    const dir = norm(aim.x - ball.x, aim.y - ball.y);
    const speed = 560 + power * 460;
    ball.vx = dir.x * speed;
    ball.vy = dir.y * speed;
    ball.owner = null;
    ball.target = null;
    ball.loose = 0;
    ball.lastTouch = player;
    state.shotFlash = 1;
    state.charge = 0;
    state.charging = false;
    player.shootCd = 0.5;
    return EVENT_KICK;
  }

  function passTo(from, to) {
    // Lead the receiver slightly, so the pass arrives where they are running to.
    const lead = 0.22;
    const tx = to.x + to.vx * lead;
    const ty = to.y + to.vy * lead;
    const dir = norm(tx - ball.x, ty - ball.y);
    const speed = 470;
    ball.vx = dir.x * speed;
    ball.vy = dir.y * speed;
    ball.owner = null;
    ball.target = to;
    ball.loose = 0;
    ball.lastTouch = from;
    from.passCd = 0.6;
    return EVENT_PASS;
  }

  function bestPass(from, wantX, wantY) {
    // The teammate best aligned with the wanted direction who is also open.
    let best = null;
    let bestScore = -Infinity;
    for (const p of players) {
      if (p.team !== from.team || p === from) continue;
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      const d = Math.hypot(dx, dy);
      if (d < 30) continue;
      let align = 1;
      if (wantX !== undefined) {
        const w = norm(wantX - from.x, wantY - from.y);
        align = (dx / d) * w.x + (dy / d) * w.y;
      }
      const forward = (p.x - from.x) * TEAMS[from.team].attack;
      let nearestOpp = Infinity;
      for (const o of players) {
        if (o.team === from.team) continue;
        nearestOpp = Math.min(nearestOpp, dist(o.x, o.y, p.x, p.y));
      }
      const score = align * 2 + forward / 400 + Math.min(nearestOpp, 200) / 200;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  function tackle(att, carrier) {
    const dir = norm(carrier.x - att.x, carrier.y - att.y);
    att.vx = dir.x * 340;
    att.vy = dir.y * 340;
    att.tackleCd = PLAYER.tackleCooldown;
    if (carrier.protect > 0) return 0;
    if (dist(att.x, att.y, ball.x, ball.y) < PLAYER.tackleRange + 6) {
      ball.owner = att;
      ball.vx = 0;
      ball.vy = 0;
      carrier.protect = PLAYER.stealProtection;
      att.protect = 0;
      // The tackled side's nearest outfielder becomes the human's player.
      if (carrier.team === 0) autoSwitch();
      return EVENT_TACKLE;
    }
    return 0;
  }

  function autoSwitch() {
    const next = nearestTo(0, ball.x, ball.y, true);
    if (next) state.controlled = players.indexOf(next);
  }

  function movePlayer(p, mx, my, sprint, dt) {
    const wantSprint = sprint && p.stamina > 1;
    let speed = p.speed;
    if (ball.owner === p) speed *= PLAYER.dribbleMul;
    if (p.team === 1 || state.auto) speed *= diff().aiSpeed;
    if (wantSprint) {
      speed *= PLAYER.sprintMul;
      p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * diff().staminaDrain * dt);
    } else {
      p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    }
    const len = Math.hypot(mx, my);
    if (len > 0.01) {
      p.vx = (mx / len) * speed;
      p.vy = (my / len) * speed;
      p.fx = mx / len;
      p.fy = my / len;
    } else {
      p.vx = 0;
      p.vy = 0;
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.left - 8, PITCH.right + 8);
    p.y = clamp(p.y + p.vy * dt, PITCH.top - 8, PITCH.bottom + 8);
  }

  // One AI brain, used for every player the human is not driving: the carrier
  // dribbles, shoots from range or passes under pressure; the rest chase, hold
  // shape, or tackle when close. The keeper guards the line and rushes out.
  function aiDrive(p, dt) {
    const oppGoalX = goalLineX(p.team);
    const ownGX = ownGoalX(p.team);
    const carrier = ball.owner;
    const d = diff();
    if (p.role === 'GK') {
      const threat = dist(ball.x, ball.y, ownGX, GOAL_CY);
      const rush = ball.owner !== null && ball.owner.team !== p.team && threat < 230;
      const guardX = ownGX + (TEAMS[p.team].attack === 1 ? 26 : -26);
      let tx = guardX;
      let ty = GOAL_CY + clamp((ball.y - GOAL_CY) * 0.45, -GOAL.halfMouth, GOAL.halfMouth);
      if (rush) {
        tx = ball.x;
        ty = ball.y;
      } else if (ball.owner === null) {
        tx = guardX;
        ty = GOAL_CY + clamp((ball.y - GOAL_CY) * 0.45, -GOAL.halfMouth, GOAL.halfMouth);
      }
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dd = Math.hypot(dx, dy);
      if (dd > 6) movePlayer(p, dx / dd, dy / dd, dd > 120, dt);
      else movePlayer(p, 0, 0, false, dt);
      return 0;
    }

    if (carrier === p) {
      const goalD = dist(p.x, p.y, oppGoalX, GOAL_CY);
      const shootRange = 360 * d.aiShot;
      const pressured = players.some((o) => o.team !== p.team && dist(o.x, o.y, p.x, p.y) < 46);
      if (p.shootCd <= 0 && goalD < shootRange && Math.abs(p.y - GOAL_CY) < GOAL.halfMouth + 120) {
        return shoot(p, 0.55 + random() * 0.45);
      }
      if (pressured && p.passCd <= 0 && random() < 0.75) {
        const mate = bestPass(p);
        if (mate) return passTo(p, mate);
      }
      // Dribble at the goal, steering around the nearest opponent.
      let mx = oppGoalX - p.x;
      let my = GOAL_CY - p.y;
      const near = players
        .filter((o) => o.team !== p.team)
        .sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0];
      if (near && dist(near.x, near.y, p.x, p.y) < 70) {
        my += p.y < near.y ? -90 : 90;
      }
      const m = norm(mx, my);
      const clear = !players.some((o) => o.team !== p.team && dist(o.x, o.y, p.x, p.y) < 70);
      movePlayer(p, m.x, m.y, clear, dt);
      return 0;
    }

    if (carrier !== null && carrier.team === p.team) {
      // Support run: push upfield into space, off the ball.
      const tx = clamp(p.homeX + TEAMS[p.team].attack * 130, PITCH.left + 20, PITCH.right - 20);
      const ty = clamp(p.homeY + (carrier.y - GOAL_CY) * 0.25, PITCH.top + 20, PITCH.bottom - 20);
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dd = Math.hypot(dx, dy);
      if (dd > 12) {
        const m = norm(dx, dy);
        movePlayer(p, m.x, m.y, false, dt);
      } else movePlayer(p, 0, 0, false, dt);
      return 0;
    }

    if (carrier !== null && carrier.team !== p.team) {
      // Defend: the nearest outfielder presses, the rest drop to shape.
      const pressers = players
        .filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y))
        .slice(0, 1);
      if (pressers.includes(p)) {
        const dx = carrier.x - p.x;
        const dy = carrier.y - p.y;
        const dd = Math.hypot(dx, dy);
        if (p.tackleCd <= 0 && dd < 44 && carrier.protect <= 0) return tackle(p, carrier);
        if (dd > 4) {
          const m = norm(dx, dy);
          movePlayer(p, m.x, m.y, dd > 60, dt);
        } else movePlayer(p, 0, 0, false, dt);
        return 0;
      }
      const tx = clamp(p.homeX + TEAMS[p.team].attack * -60, PITCH.left + 20, PITCH.right - 20);
      const dx = tx - p.x;
      const dy = p.homeY - p.y;
      const dd = Math.hypot(dx, dy);
      if (dd > 12) {
        const m = norm(dx, dy);
        movePlayer(p, m.x, m.y, false, dt);
      } else movePlayer(p, 0, 0, false, dt);
      return 0;
    }

    // Loose ball: the nearest outfielder chases, the rest hold.
    const chaser = nearestTo(p.team, ball.x, ball.y, true);
    if (chaser === p) {
      const dx = ball.x - p.x;
      const dy = ball.y - p.y;
      const dd = Math.hypot(dx, dy);
      if (dd > 4) {
        const m = norm(dx, dy);
        movePlayer(p, m.x, m.y, dd > 80, dt);
      } else movePlayer(p, 0, 0, false, dt);
    } else {
      const dx = p.homeX - p.x;
      const dy = p.homeY - p.y;
      const dd = Math.hypot(dx, dy);
      if (dd > 12) {
        const m = norm(dx, dy);
        movePlayer(p, m.x, m.y, false, dt);
      } else movePlayer(p, 0, 0, false, dt);
    }
    return 0;
  }

  function stepBall(dt) {
    let events = 0;
    if (ball.owner !== null) {
      const o = ball.owner;
      ball.x = o.x + o.fx * (PLAYER.radius + BALL.radius - 2);
      ball.y = o.y + o.fy * (PLAYER.radius + BALL.radius - 2);
      ball.vx = 0;
      ball.vy = 0;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const drag = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
      if (ball.loose > 1.0) ball.target = null;
    }
    ball.loose += dt;

    // Goal? The ball must cross the line inside the mouth.
    if (ball.x < PITCH.left - 4 && Math.abs(ball.y - GOAL_CY) < GOAL.halfMouth) {
      return onGoal(1, dt);
    }
    if (ball.x > PITCH.right + 4 && Math.abs(ball.y - GOAL_CY) < GOAL.halfMouth) {
      return onGoal(0, dt);
    }
    // Otherwise the ball bounces off the boards and the line outside the mouth.
    if (ball.y < PITCH.top + BALL.radius) {
      ball.y = PITCH.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.55;
    }
    if (ball.y > PITCH.bottom - BALL.radius) {
      ball.y = PITCH.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    if (ball.x < PITCH.left - GOAL.depth) {
      ball.x = PITCH.left - GOAL.depth;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > PITCH.right + GOAL.depth) {
      ball.x = PITCH.right + GOAL.depth;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }

    // Trapping: a slow ball is caught, a hot shot is parried, never bare-handed.
    for (const p of players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d > PLAYER.radius + BALL.radius + 4) continue;
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > BALL.trapSpeed) {
        const away = norm(ball.x - p.x, ball.y - p.y);
        ball.vx = away.x * speed * 0.45;
        ball.vy = away.y * speed * 0.45;
        ball.x += away.x * 6;
        ball.y += away.y * 6;
        if (p.role === 'GK') events |= EVENT_SAVE;
        ball.target = null;
        break;
      }
      // A pass is reserved for its receiver only while it is still travelling
      // to them. Once it has sat for a second, it is up for grabs: without
      // this a pass whose receiver never arrives leaves a ball nobody may
      // trap, and the two nearest chasers lock nose-to-nose over it forever.
      if (ball.target !== null && ball.target !== p && ball.loose < 1.0) continue;
      if (p.role === 'GK' && speed > 420 && random() < 0.45) {
        const away = norm(ball.x - p.x, ball.y - p.y);
        ball.vx = away.x * 300;
        ball.vy = away.y * 300;
        events |= EVENT_SAVE;
        ball.target = null;
        break;
      }
      ball.owner = p;
      ball.vx = 0;
      ball.vy = 0;
      ball.target = null;
      ball.loose = 0;
      ball.lastTouch = p;
      if (p.team === 1) {
        // Herons win it: the human's marker jumps to the nearest Fox.
        autoSwitch();
      }
      break;
    }
    return events;
  }

  function onGoal(team, dt) {
    state.score[team] += 1;
    // The scorer is whoever last touched the ball: by the time it crosses the
    // line the shot is in flight and ball.owner is already null.
    const scorer = ball.lastTouch;
    state.goals.push({ team, second: state.elapsed, num: scorer ? scorer.num : 9 });
    state.phase = 'goal';
    state.banner = { team, t: GOAL_BANNER_SECONDS };
    state.kickoffTeam = 1 - team;
    ball.vx = 0;
    ball.vy = 0;
    return EVENT_GOAL;
  }

  function scriptGoal(team) {
    // Staging helper for the goal screenshot only: records a goal exactly as a
    // real one would, without playing it out. Never called during a live match.
    state.score[team] += 1;
    state.goals.push({ team, second: state.elapsed, num: 9 });
    state.phase = 'goal';
    state.banner = { team, t: GOAL_BANNER_SECONDS };
    state.kickoffTeam = 1 - team;
    ball.owner = null;
    ball.vx = 0;
    ball.vy = 0;
    return EVENT_GOAL;
  }

  // Keep bodies apart: without this a carrier and a chaser lock nose-to-nose
  // and neither can move, which used to freeze whole passages of play.
  function separate() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 4;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  /**
   * One fixed step. `input` is the human's frame ({mx, my, sprint, spaceDown,
   * spaceUp, pass, click, switch} — every field optional). With `auto` true the
   * human's player is AI-driven too, which is how the title screen and the
   * screenshot scenes play themselves.
   */
  function step(dt, input, auto) {
    let events = 0;
    const inp = input || {};
    if (state.phase === 'over') return 0;

    if (state.phase === 'goal') {
      state.banner.t -= dt;
      if (state.banner.t <= 0) {
        state.banner = null;
        state.phase = 'play';
        placeTeams(state.kickoffTeam);
      }
      return 0;
    }

    state.elapsed += dt;
    if (state.elapsed >= MATCH_SECONDS) {
      state.elapsed = MATCH_SECONDS;
      state.phase = 'over';
      state.banner = null;
      return EVENT_FULLTIME;
    }

    for (const p of players) {
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.protect > 0) p.protect -= dt;
      if (p.shootCd > 0) p.shootCd -= dt;
      if (p.passCd > 0) p.passCd -= dt;
    }
    if (state.shotFlash > 0) state.shotFlash -= dt;

    const controlled = players[state.controlled];
    const useAuto = auto === true || state.auto;

    for (const p of players) {
      const isControlled = p === controlled && !useAuto && p.team === 0;
      if (isControlled) {
        // Human drive: Space with the ball charges a shot, Space without it
        // lunges a tackle; X passes; a click passes toward the click.
        if (ball.owner === p) {
          if (inp.spaceDown) state.charging = true;
          if (state.charging) state.charge = Math.min(1, state.charge + dt / 0.85);
          if (inp.spaceUp && state.charging) {
            events |= shoot(p, 0.35 + state.charge * 0.65);
          }
          if (inp.pass) {
            const mate = bestPass(p);
            if (mate) events |= passTo(p, mate);
          }
          if (inp.click) {
            const mate = bestPass(p, inp.click.x, inp.click.y);
            if (mate) events |= passTo(p, mate);
          }
        } else if (ball.owner !== null && ball.owner.team !== 0) {
          if (inp.spaceDown && p.tackleCd <= 0) {
            events |= tackle(p, ball.owner);
          }
          if (inp.pass && ball.owner === null) {
            // X with a loose ball: knock it toward the nearest mate.
          }
        }
        if (inp.switch) autoSwitch();
        movePlayer(p, inp.mx || 0, inp.my || 0, !!inp.sprint, dt);
      } else {
        events |= aiDrive(p, dt);
      }
    }

    // A loose ball the human's side can win with a click-pass target set.
    if (ball.owner === null && inp.click && ball.target === null) {
      const mate = nearestTo(0, inp.click.x, inp.click.y, false);
      if (mate && dist(mate.x, mate.y, ball.x, ball.y) < 260) ball.target = mate;
    }

    separate();
    events |= stepBall(dt);
    return events;
  }

  reset(1);
  return { state, reset, step, scriptGoal, autoSwitch };
}
