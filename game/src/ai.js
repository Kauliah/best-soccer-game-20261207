// Harbor Derby — the brains of the other nine players (and the demo pilot).
// One job: decide where each AI player runs, when they pass, shoot and tackle,
// where the goalkeeper stands and dives, and where everyone lines up at kickoff.
// Pure decisions: it returns wanted movement and actions; game.js applies them.

import { GOAL, GOAL_CENTER_Y, PITCH, TEAMS, TUNING } from './config.js';
import { clamp, dist, goalTarget } from './physics.js';

/** Kickoff formation for one team: goalkeeper, two defenders, midfielder, forward. */
export function formation(teamKey, isKickingOff) {
  const team = TEAMS[teamKey];
  const dir = team.attack; // +1 home attacks right, -1 away attacks left
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  const f = (fx, fy) => ({ x: cx + dir * fx, y: cy + fy });
  const spots = [
    { role: 'GK', ...f(-dir * (PITCH.w / 2 - 46), 0) },
    { role: 'DF', ...f(-250, -118) },
    { role: 'DF', ...f(-250, 118) },
    { role: 'MF', ...f(-110, 0) },
    { role: 'FW', ...f(isKickingOff ? -26 : 130, 0) },
  ];
  // The kickoff forward stands on the ball; the rest hold their shape.
  return spots;
}

/** The spot a player drifts back toward when the ball is elsewhere. */
export function homeSpot(player, ball) {
  const shift = clamp((ball.x - (PITCH.x + PITCH.w / 2)) * 0.22, -95, 95);
  const shiftY = clamp((ball.y - GOAL_CENTER_Y) * 0.18, -60, 60);
  return { x: player.homeX + shift, y: player.homeY + shiftY };
}

function nearestOpponent(state, player) {
  let best = null;
  let bestD = Infinity;
  for (const other of state.players) {
    if (other.team === player.team) continue;
    const d = dist(player.x, player.y, other.x, other.y);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return { player: best, dist: bestD };
}

/** Pick the best pass target: open, ahead of the ball, and not too far. */
export function bestPassTarget(state, passer) {
  const team = TEAMS[passer.team];
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const d = dist(passer.x, passer.y, mate.x, mate.y);
    if (d < 40) continue;
    const forward = (mate.x - passer.x) * team.attack;
    let nearest = Infinity;
    for (const opp of state.players) {
      if (opp.team === passer.team) continue;
      nearest = Math.min(nearest, dist(mate.x, mate.y, opp.x, opp.y));
    }
    // Progress matters: a forward pass beats a sideways one, and a pass
    // shorter than a stride is never the answer.
    const score = forward * 1.0 + Math.min(nearest, 220) - d * 0.35 - (d < 80 ? 60 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * Decide one AI player's movement and actions for this tick.
 * Returns { mx, my, sprint, pass, shoot, shootPower, target } where mx/my is a
 * unit movement direction and pass/shoot are one-shot intents for game.js.
 */
export function decidePlayer(state, player, dt) {
  const rng = state.rng;
  const ball = state.ball;
  const team = TEAMS[player.team];
  const targetGoal = goalTarget(player.team === 'home' ? 'away' : 'home');
  const out = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, shootPower: 0.8, target: null };
  const goTo = (x, y, speed, sprint = false) => {
    const dx = x - player.x;
    const dy = y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) return;
    out.mx = (dx / d) * speed;
    out.my = (dy / d) * speed;
    out.sprint = sprint;
  };

  const carrier = ball.owner;
  const myTeamHasBall = carrier && carrier.team === player.team;
  const iAmCarrier = carrier === player;

  // --- Goalkeeper: hold the line, track the ball, rush a close danger. ---
  if (player.role === 'GK') {
    const lineX = goalLineX(player.team) + (player.team === 'home' ? 34 : -34);
    const ballComing =
      !carrier || carrier.team !== player.team
        ? Math.sign(ball.vx || 0) === (player.team === 'home' ? -1 : 1) &&
          Math.hypot(ball.vx, ball.vy) > 260
        : false;
    const danger = dist(ball.x, ball.y, lineX, player.y);
    if (!carrier && ballComing && danger < 300 && Math.hypot(ball.vx, ball.vy) > 420) {
      // Dive: burst at the ball's line to cut the shot off.
      goTo(ball.x, ball.y, TUNING.diveSpeed, true);
      return out;
    }
    if (!carrier && dist(ball.x, ball.y, player.x, player.y) < 210 && Math.hypot(ball.vx, ball.vy) < 320) {
      goTo(ball.x, ball.y, TUNING.goalkeeperSpeed, true); // come out and collect a loose ball
      return out;
    }
    const guardY = clamp(
      GOAL_CENTER_Y + (ball.y - GOAL_CENTER_Y) * 0.55,
      GOAL_CENTER_Y - GOAL.mouth / 2 + 12,
      GOAL_CENTER_Y + GOAL.mouth / 2 - 12,
    );
    const pushOut = clamp(Math.abs(ball.x - (PITCH.x + PITCH.w / 2)) * -0.02 + 26, 10, 46);
    goTo(lineX + (player.team === 'home' ? pushOut : -pushOut), guardY, TUNING.goalkeeperSpeed);
    return out;
  }

  // --- With the ball: dribble upfield, shoot in range, pass when pressed. ---
  if (iAmCarrier) {
    const goalD = dist(player.x, player.y, targetGoal.x, targetGoal.y);
    const press = nearestOpponent(state, player);
    // Just received the ball (or just kicked off): dribble, don't force a
    // pass or a shot — this stops the pass-every-half-second ping-pong.
    if (player.settle > 0) {
      goTo(targetGoal.x, player.y, TUNING.walkSpeed);
      return out;
    }
    const ahead = { x: player.x + team.attack * 60, y: player.y };
    const blocker = nearestOpponent(state, { x: ahead.x, y: ahead.y, team: player.team });
    let tx = targetGoal.x;
    let ty = targetGoal.y + (rng() - 0.5) * 60;
    // Steer around a defender standing right in the dribbling lane.
    if (blocker.player && blocker.dist < 55) {
      ty = player.y + (player.y < GOAL_CENTER_Y ? 90 : -90);
      tx = player.x + team.attack * 120;
    }
    if (goalD < TUNING.shootRange) {
      out.shoot = true;
      out.shootPower = clamp(0.55 + (1 - goalD / TUNING.shootRange) * 0.45, 0.55, 1);
      out.target = { x: targetGoal.x, y: GOAL_CENTER_Y + (player.y < GOAL_CENTER_Y ? 52 : -52) };
      return out;
    }
    if (press.dist < TUNING.passWhenPressedWithin) {
      const mate = bestPassTarget(state, player);
      if (mate) {
        out.pass = true;
        out.target = mate;
        return out;
      }
    }
    // Dribbling is slower than running: defenders can catch a carrier.
    const sprinting = goalD < 420;
    goTo(tx, ty, sprinting ? TUNING.dribbleSprint : TUNING.dribbleSpeed, sprinting);
    return out;
  }

  // --- Teammates of the carrier: offer support ahead of the ball. ---
  if (myTeamHasBall) {
    const spot = homeSpot(player, ball);
    const aheadX = clamp(spot.x + team.attack * 90, PITCH.x + 40, PITCH.x + PITCH.w - 40);
    const aheadY = clamp(spot.y + (carrier.y < GOAL_CENTER_Y ? -30 : 30), PITCH.y + 30, PITCH.y + PITCH.h - 30);
    // Forwards push beyond the ball; defenders hold a covering shape.
    const x = player.role === 'FW' ? Math.max(aheadX, carrier.x + team.attack * 60) : aheadX;
    goTo(x, aheadY, TUNING.walkSpeed);
    return out;
  }

  // --- Defending: the nearest player presses the carrier, the next cuts the lane. ---
  const pressers = state.players
    .filter((p) => p.team === player.team && p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  const myPressRank = pressers.indexOf(player);
  if (myPressRank === 0 && carrier) {
    const lead = 0.18;
    goTo(carrier.x + carrier.vx * lead, carrier.y + carrier.vy * lead, TUNING.walkSpeed, true);
    return out;
  }
  if (myPressRank === 1 && carrier) {
    // Goal-side: sit between the carrier and our own goal.
    const ownGoal = goalTarget(player.team);
    const gx = carrier.x + (ownGoal.x - carrier.x) * 0.35;
    const gy = carrier.y + (ownGoal.y - carrier.y) * 0.35;
    goTo(gx, gy, TUNING.walkSpeed);
    return out;
  }
  if (!carrier) {
    // Loose ball: the closest two chase it, the rest hold shape.
    if (myPressRank <= 1) {
      goTo(ball.x, ball.y, TUNING.walkSpeed, myPressRank === 0);
      return out;
    }
  }
  const spot = homeSpot(player, ball);
  goTo(spot.x, spot.y, TUNING.walkSpeed);
  return out;
}

function goalLineX(team) {
  return team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

/**
 * The demo pilot: drives the human-controlled player while screenshots are
 * staged, so the staged frames show a real match being played, not a pose.
 * It plays like a decent amateur: chase the ball, dribble, shoot in range.
 */
export function demoInput(state) {
  const me = state.players[state.controlledIndex];
  if (!me) return { mx: 0, my: 0, sprint: false, pass: false, shoot: false, shootPower: 0, target: null };
  // Reuse the AI brain for the controlled player, then translate its intent.
  // decidePlayer only reads the player, so passing the real object is safe.
  const decision = decidePlayer(state, me, 1 / 60);
  return {
    mx: decision.mx,
    my: decision.my,
    sprint: decision.sprint,
    pass: decision.pass,
    shoot: decision.shoot,
    shootPower: decision.shootPower,
    target: decision.target,
  };
}
