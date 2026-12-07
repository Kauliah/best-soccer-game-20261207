// Harbor Derby — the match itself.
// One job: the state machine (title → kickoff → play → goal → full-time) and
// everything that changes the match: movement, stamina, passing, shooting,
// tackling, goalkeeping, the clock and the score. Rendering lives in render.js,
// decisions live in ai.js, movement maths lives in physics.js.

import {
  GOAL,
  GOAL_CENTER_Y,
  GOAL_CELEBRATION_SECONDS,
  KICKOFF_COUNTDOWN_SECONDS,
  MATCH_SECONDS,
  PITCH,
  TEAMS,
  TUNING,
} from './config.js';
import { bestPassTarget, decidePlayer, formation } from './ai.js';
import { canTrap, carryBall, clamp, dist, goalTarget, movePlayer, separatePlayers, stepBall } from './physics.js';

/** Deterministic RNG (mulberry32) so a seed always replays the same match. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CROWD_COLORS = ['#f5d76e', '#e74c3c', '#3498db', '#f1c40f', '#ecf0f1', '#e67e22', '#9b59b6', '#2ecc71'];
const CONFETTI_COLORS = ['#12b5a5', '#f2622e', '#f5d76e', '#ecf0f1', '#3498db'];

const NUMBERS = { GK: 1, DF: 2, MF: 8, FW: 9 };
const AWAY_NUMBERS = { GK: 1, DF: 4, MF: 7, FW: 10 };

function makePlayer(teamKey, spot, index) {
  return {
    team: teamKey,
    role: spot.role,
    number: teamKey === 'home' ? NUMBERS[spot.role] + (spot.role === 'DF' ? index : 0) : AWAY_NUMBERS[spot.role],
    x: spot.x,
    y: spot.y,
    homeX: spot.x,
    homeY: spot.y,
    vx: 0,
    vy: 0,
    facing: TEAMS[teamKey].attack > 0 ? 0 : Math.PI,
    stamina: TUNING.staminaMax,
    tackleCd: 0,
    tackleImmune: 0,
    settle: 0,
    stagger: 0,
    stumble: 0,
    passCd: 0,
  };
}

function makeCrowd(rng) {
  const crowd = [];
  for (let i = 0; i < TUNING.crowdCount; i += 1) {
    const top = rng() < 0.5;
    crowd.push({
      x: 16 + rng() * 1248,
      y: top ? 8 + rng() * 70 : 640 + rng() * 68,
      color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
      phase: rng() * Math.PI * 2,
      size: 2.6 + rng() * 2.4,
    });
  }
  return crowd;
}

/** A fresh match: title screen, teams in kickoff shape, ball on the centre spot. */
export function createMatch(seed, sound) {
  const rng = mulberry32(seed);
  const players = [];
  for (const spot of formation('home', true)) players.push(makePlayer('home', spot, players.length));
  for (const spot of formation('away', false)) players.push(makePlayer('away', spot, players.length));
  // Second defender wears 3, not 2 twice.
  players[2].number = 3;
  players[7].number = 5;
  return {
    seed,
    rng,
    sound,
    time: 0,
    phase: 'title',
    phaseT: 0,
    clock: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    players,
    ball: { x: PITCH.x + PITCH.w / 2, y: GOAL_CENTER_Y, z: 0, vx: 0, vy: 0, vz: 0, owner: players[4], intended: null },
    kickoffTeam: 'home',
    controlledIndex: 4,
    charge: 0,
    goalTeam: null,
    goalScorer: null,
    cheer: 0.12,
    confetti: [],
    message: '',
    messageT: 0,
    demo: false,
    frozen: false,
    paused: false,
    stats: { shots: { home: 0, away: 0 }, passes: { home: 0, away: 0 }, tackles: { home: 0, away: 0 } },
    crowd: makeCrowd(rng),
  };
}

/** Line everyone up and put the ball on the centre spot for `teamKey`. */
export function resetToKickoff(state, teamKey) {
  state.kickoffTeam = teamKey;
  const homeSpots = formation('home', teamKey === 'home');
  const awaySpots = formation('away', teamKey === 'away');
  state.players.forEach((player, i) => {
    const spot = i < 5 ? homeSpots[i] : awaySpots[i - 5];
    player.x = spot.x;
    player.y = spot.y;
    player.homeX = spot.x;
    player.homeY = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.stamina = TUNING.staminaMax;
    player.tackleCd = 0;
    player.tackleImmune = 0;
    player.settle = 0;
    player.stagger = 0;
    player.stumble = 0;
    player.passCd = 0;
  });
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = GOAL_CENTER_Y;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = state.players[teamKey === 'home' ? 4 : 9];
  state.ball.owner.settle = 1.2; // the kickoff taker dribbles first, no cheap instant shot
  state.ball.intended = null;
  state.controlledIndex = 4; // you always play the Herons; index 4 is their forward
  state.charge = 0;
  state.phase = 'kickoff';
  state.phaseT = KICKOFF_COUNTDOWN_SECONDS;
  state.message = teamKey === 'home' ? 'HERONS KICK OFF' : 'FOXES KICK OFF';
  state.messageT = KICKOFF_COUNTDOWN_SECONDS;
}

/** "02:00" style clock text. */
export function clockText(state) {
  const seconds = Math.max(0, Math.ceil(state.clock));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function spawnConfetti(state, x, y) {
  for (let i = 0; i < 130; i += 1) {
    state.confetti.push({
      x: x + (state.rng() - 0.5) * 120,
      y: y + (state.rng() - 0.5) * 60,
      vx: (state.rng() - 0.5) * 260,
      vy: -80 - state.rng() * 260,
      color: CONFETTI_COLORS[Math.floor(state.rng() * CONFETTI_COLORS.length)],
      life: 1.6 + state.rng() * 1.2,
      size: 3 + state.rng() * 4,
      rot: state.rng() * Math.PI,
      vr: (state.rng() - 0.5) * 12,
    });
  }
}

function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.vy += 300 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    c.life -= dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < 740);
}

function onGoal(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  state.goalTeam = scoringTeam;
  state.goalScorer = state.ball.lastTouch;
  state.phase = 'goal';
  state.phaseT = GOAL_CELEBRATION_SECONDS;
  state.cheer = 1;
  const goalX = scoringTeam === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  spawnConfetti(state, goalX, GOAL_CENTER_Y);
  state.ball.owner = null;
  state.ball.intended = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.sound?.horn();
  state.sound?.cheer();
}

/**
 * Stage a goal from the outside (screenshot fallback): same celebration,
 * score and crowd reaction as a real goal, ball parked in the net.
 */
export function forceGoal(state, scoringTeam) {
  state.ball.x = scoringTeam === 'home' ? PITCH.x + PITCH.w - 8 : PITCH.x + 8;
  state.ball.y = GOAL_CENTER_Y;
  state.ball.lastTouch = state.players[scoringTeam === 'home' ? 4 : 9];
  onGoal(state, scoringTeam);
}

function endMatch(state) {
  state.clock = 0;
  state.phase = 'fulltime';
  state.phaseT = 0;
  state.message = '';
  state.sound?.whistle(3);
}

function pickPassTarget(state, passer, point) {
  if (point) {
    // Click pass: the teammate closest to the ray from passer through the click.
    const dx = point.x - passer.x;
    const dy = point.y - passer.y;
    const len = Math.hypot(dx, dy) || 1;
    let best = null;
    let bestD = Infinity;
    for (const mate of state.players) {
      if (mate.team !== passer.team || mate === passer) continue;
      const mx = mate.x - passer.x;
      const my = mate.y - passer.y;
      const along = (mx * dx + my * dy) / len;
      if (along < 30) continue;
      const across = Math.abs((mx * dy - my * dx) / len);
      const score = across + Math.max(0, 500 - along) * 0.05;
      if (score < bestD) {
        bestD = score;
        best = mate;
      }
    }
    if (best) return best;
  }
  return bestPassTarget(state, passer);
}

function doPass(state, passer, target) {
  if (state.ball.owner !== passer || !target) return;
  const lead = 0.28;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const d = dist(passer.x, passer.y, tx, ty);
  const speed = clamp(TUNING.passSpeed + d * TUNING.passSpeedPerPx, TUNING.passSpeed, TUNING.maxPassSpeed);
  state.ball.owner = null;
  state.ball.intended = target;
  state.ball.vx = ((tx - passer.x) / d) * speed;
  state.ball.vy = ((ty - passer.y) / d) * speed;
  state.ball.vz = 0;
  state.ball.z = 0;
  state.ball.lastTouch = passer;
  passer.passCd = 0.5;
  state.stats.passes[passer.team] += 1;
  state.sound?.tap();
}

function doShoot(state, shooter, targetPoint, power) {
  if (state.ball.owner !== shooter) return;
  const p = clamp(power, 0.3, 1);
  const speed = TUNING.shotMinSpeed + (TUNING.shotMaxSpeed - TUNING.shotMinSpeed) * p;
  // Harder shots are wilder: the aim wanders, so some fly wide or over.
  const spread = 12 + 48 * p;
  const tx = targetPoint.x;
  const ty = targetPoint.y + (state.rng() - 0.5) * spread * 2;
  const dx = tx - shooter.x;
  const dy = ty - shooter.y;
  const d = Math.hypot(dx, dy) || 1;
  state.ball.owner = null;
  state.ball.intended = null;
  state.ball.vx = (dx / d) * speed;
  state.ball.vy = (dy / d) * speed;
  state.ball.vz = TUNING.shotLift * p;
  state.ball.lastTouch = shooter;
  state.stats.shots[shooter.team] += 1;
  state.sound?.kick(p);
}

/** Where the controlled player's shot is aimed: mouse when it is upfield, else the far post. */
function aimPoint(state, player, mouse) {
  const attackGoal = goalTarget(player.team === 'home' ? 'away' : 'home');
  const keeper = state.players.find((p) => p.team !== player.team && p.role === 'GK');
  const farPost = keeper && keeper.y < GOAL_CENTER_Y ? GOAL_CENTER_Y + 52 : GOAL_CENTER_Y - 52;
  let y = farPost;
  if (mouse) {
    const attackingRight = TEAMS[player.team].attack > 0;
    const mouseUpfield = attackingRight ? mouse.x > PITCH.x + PITCH.w / 2 : mouse.x < PITCH.x + PITCH.w / 2;
    if (mouseUpfield) y = clamp(mouse.y, GOAL_CENTER_Y - GOAL.mouth / 2 + 14, GOAL_CENTER_Y + GOAL.mouth / 2 - 14);
  }
  return { x: attackGoal.x, y };
}

function speedFor(player, sprinting) {
  if (player.stamina < TUNING.tiredBelow) return TUNING.tiredSpeed;
  if (player.role === 'GK') return TUNING.goalkeeperSpeed;
  if (sprinting && player.stamina > 1) return TUNING.sprintSpeed;
  return TUNING.walkSpeed;
}

function applyStamina(player, sprinting, moving, dt) {
  if (sprinting && moving && player.stamina > 0) {
    player.stamina = Math.max(0, player.stamina - TUNING.sprintDrain * dt);
  } else {
    const rate = moving ? TUNING.staminaRegen : TUNING.staminaRegenIdle;
    player.stamina = Math.min(TUNING.staminaMax, player.stamina + rate * dt);
  }
}

function updatePlay(state, input, dt) {
  state.clock -= dt;
  if (state.clock <= 0) {
    endMatch(state);
    return;
  }

  const ball = state.ball;
  const me = state.players[state.controlledIndex];

  // Control switches: to the carrier when we win the ball, else to our
  // nearest outfield player to the ball.
  if (ball.owner && ball.owner.team === 'home') {
    state.controlledIndex = state.players.indexOf(ball.owner);
  } else if (!ball.owner || ball.owner.team === 'away') {
    let best = -1;
    let bestD = Infinity;
    state.players.forEach((p, i) => {
      if (p.team !== 'home' || p.role === 'GK') return;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) state.controlledIndex = best;
  }

  // --- Move everyone. ---
  for (let i = 0; i < state.players.length; i += 1) {
    const player = state.players[i];
    player.tackleCd = Math.max(0, player.tackleCd - dt);
    player.tackleImmune = Math.max(0, (player.tackleImmune ?? 0) - dt);
    player.settle = Math.max(0, (player.settle ?? 0) - dt);
    player.stagger = Math.max(0, player.stagger - dt);
    player.stumble = Math.max(0, player.stumble - dt);
    player.passCd = Math.max(0, player.passCd - dt);
    let wantVx = 0;
    let wantVy = 0;
    let sprinting = false;
    if (i === state.controlledIndex) {
      let speed = speedFor(player, input.sprint);
      if (ball.owner === player) {
        // Dribbling is slower than running: defenders can catch a carrier.
        speed = Math.min(speed, input.sprint && player.stamina > 1 ? TUNING.dribbleSprint : TUNING.dribbleSpeed);
      }
      const mag = Math.hypot(input.mx, input.my);
      if (mag > 0.01) {
        wantVx = (input.mx / Math.max(1, mag)) * speed * Math.min(1, mag);
        wantVy = (input.my / Math.max(1, mag)) * speed * Math.min(1, mag);
        sprinting = input.sprint && player.stamina > 1;
      }
      if (player.stumble > 0) {
        wantVx *= 0.5;
        wantVy *= 0.5;
      }
      // Shot charging: hold Space, release to shoot.
      if (input.shootHeld && ball.owner === player) {
        state.charge = Math.min(1, state.charge + dt / 0.9);
      }
      if (input.shootRelease && ball.owner === player && player.settle <= 0) {
        const power = input.shootPower ?? 0.35 + 0.65 * state.charge;
        doShoot(state, player, aimPoint(state, player, input.aim), power);
        state.charge = 0;
      }
      if (input.pass && ball.owner === player && player.passCd <= 0 && player.settle <= 0) {
        const target = input.passTarget ?? pickPassTarget(state, player, input.passPoint);
        doPass(state, player, target);
      }
    } else {
      const decision = decidePlayer(state, player, dt);
      let dx = decision.mx;
      let dy = decision.my;
      sprinting = decision.sprint && player.stamina > 1;
      if (sprinting) {
        // A sprint lifts a plain run to sprint speed — but a dribble stays a
        // dribble and a dive stays a dive, so only plain runs are rescaled.
        const m = Math.hypot(dx, dy);
        if (m > 0.01 && Math.abs(m - TUNING.walkSpeed) < 1) {
          const s = TUNING.sprintSpeed / m;
          dx *= s;
          dy *= s;
        }
      }
      const factor = player.stamina < TUNING.tiredBelow ? 0.72 : 1;
      wantVx = dx * factor;
      wantVy = dy * factor;
      if (player.stumble > 0) {
        wantVx *= 0.5;
        wantVy *= 0.5;
      }
      if (decision.shoot && ball.owner === player) {
        doShoot(state, player, decision.target, decision.shootPower);
      } else if (decision.pass && ball.owner === player && player.passCd <= 0) {
        doPass(state, player, decision.target);
      }
    }
    const moving = Math.hypot(wantVx, wantVy) > 10;
    applyStamina(player, sprinting, moving, dt);
    movePlayer(player, wantVx, wantVy, dt);
  }
  separatePlayers(state.players);

  // --- Tackling: an opponent touching the carrier tries to win the ball. ---
  const carrier = ball.owner;
  if (carrier && carrier.tackleImmune <= 0) {
    for (const opp of state.players) {
      if (opp.team === carrier.team || opp.tackleCd > 0) continue;
      if (dist(opp.x, opp.y, carrier.x, carrier.y) < TUNING.tackleRange) {
        opp.tackleCd = TUNING.tackleCooldown;
        state.stats.tackles[opp.team] += 1;
        if (state.rng() < TUNING.tackleSuccess) {
          // Won it: the ball pops loose away from the carrier.
          const dx = carrier.x - opp.x;
          const dy = carrier.y - opp.y;
          const d = Math.hypot(dx, dy) || 1;
          ball.owner = null;
          ball.intended = null;
          ball.vx = (dx / d) * 260 + (state.rng() - 0.5) * 120;
          ball.vy = (dy / d) * 260 + (state.rng() - 0.5) * 120;
          ball.vz = 40;
          carrier.stagger = TUNING.staggerSeconds;
          carrier.tackleImmune = 0.7;
          state.sound?.tap();
        } else {
          opp.tackleCd = TUNING.tackleFailCooldown;
          opp.stumble = 0.35;
        }
        break;
      }
    }
  }

  // --- Ball: dribble with its owner, or roll free and be trapped. ---
  if (ball.owner) {
    carryBall(ball, ball.owner);
  } else {
    const result = stepBall(ball, dt);
    if (result === 'goal-home') {
      onGoal(state, 'home');
      return;
    }
    if (result === 'goal-away') {
      onGoal(state, 'away');
      return;
    }
    // Trapping, nearest first. A staggered player cannot pick it up yet.
    // A goalkeeper parries a ball too fast to catch: it flies back out.
    const order = [...state.players].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    for (const p of order) {
      if (p.stagger > 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      const speed = Math.hypot(ball.vx, ball.vy);
      if (p.role === 'GK' && p.tackleCd <= 0 && d < 30 && speed >= 950) {
        const outward = p.team === 'home' ? 1 : -1;
        ball.vx = outward * (320 + state.rng() * 200);
        ball.vy = (state.rng() - 0.5) * 560;
        ball.vz = 130;
        ball.intended = null;
        p.tackleCd = 0.9;
        state.sound?.tap();
        break;
      }
      if (canTrap(ball, p, ball.intended === p)) {
        ball.owner = p;
        ball.intended = null;
        p.settle = 0.45; // a fresh touch: dribble before passing again
        break;
      }
    }
  }

  if (state.messageT > 0) state.messageT -= dt;
}

/** One frame of the match. `input` is the normalised snapshot from main.js. */
export function update(state, input, dt) {
  if (state.paused || state.frozen) return;
  state.time += dt;
  state.cheer += ((state.phase === 'goal' ? 1 : 0.12) - state.cheer) * Math.min(1, dt * (state.phase === 'goal' ? 6 : 0.4));
  updateConfetti(state, dt);
  if (state.messageT > 0) state.messageT -= dt;

  switch (state.phase) {
    case 'title': {
      if (input.start) {
        state.sound?.unlock();
        state.sound?.click();
        resetToKickoff(state, 'home');
        state.sound?.whistle(1);
      }
      break;
    }
    case 'kickoff': {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        state.phase = 'play';
        state.message = 'KICK OFF!';
        state.messageT = 0.9;
      }
      break;
    }
    case 'play': {
      updatePlay(state, input, dt);
      break;
    }
    case 'goal': {
      // Celebration: scorers run, the crowd roars, then back to kickoff.
      state.phaseT -= dt;
      for (const p of state.players) {
        if (p.team === state.goalTeam && p.role !== 'GK') {
          const gx = state.goalTeam === 'home' ? PITCH.x + PITCH.w - 160 : PITCH.x + 160;
          movePlayer(p, (gx - p.x) * 2.2, (GOAL_CENTER_Y - p.y) * 2.2 + Math.sin(state.time * 6 + p.number) * 30, dt);
        }
      }
      if (state.phaseT <= 0) resetToKickoff(state, state.goalTeam === 'home' ? 'away' : 'home');
      break;
    }
    case 'fulltime': {
      if (input.restart) {
        state.sound?.click();
        state.score = { home: 0, away: 0 };
        state.clock = MATCH_SECONDS;
        state.stats = { shots: { home: 0, away: 0 }, passes: { home: 0, away: 0 }, tackles: { home: 0, away: 0 } };
        resetToKickoff(state, 'home');
        state.sound?.whistle(1);
      }
      break;
    }
    default:
      break;
  }
}
