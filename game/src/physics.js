// Harbor Derby — movement and collision.
// One job: how the ball and the players move, and what happens when they meet
// the walls, the posts, the goal mouths and each other. Pure functions over
// plain state objects; no rendering, no input, no decisions.

import { GOAL, GOAL_CENTER_Y, PITCH, TUNING } from './config.js';

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Clamp a value into a range. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Move a player toward a wanted velocity, with acceleration smoothing. */
export function movePlayer(player, wantVx, wantVy, dt) {
  const k = Math.min(1, TUNING.accel * dt);
  player.vx += (wantVx - player.vx) * k;
  player.vy += (wantVy - player.vy) * k;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const r = TUNING.playerRadius;
  // Goalkeepers may step into their own goal mouth; everyone else stays on the pitch.
  const inMouth =
    Math.abs(player.y - GOAL_CENTER_Y) < GOAL.mouth / 2 - 4 &&
    (player.team === 'home'
      ? player.x < PITCH.x + GOAL.depth
      : player.x > PITCH.x + PITCH.w - GOAL.depth);
  const minX = PITCH.x + r - (inMouth && player.team === 'home' ? GOAL.depth : 0);
  const maxX = PITCH.x + PITCH.w - r + (inMouth && player.team === 'away' ? GOAL.depth : 0);
  player.x = clamp(player.x, minX, maxX);
  player.y = clamp(player.y, PITCH.y + r, PITCH.y + PITCH.h - r);
  // Face the direction of travel (used for dribbling and kit numbers).
  if (Math.abs(player.vx) > 12 || Math.abs(player.vy) > 12) {
    player.facing = Math.atan2(player.vy, player.vx);
  }
}

/** Push overlapping players apart so they cannot stand inside each other. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = TUNING.playerRadius * 2 - 1;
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

function goalLineX(team) {
  return team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

/** Where a team's goal mouth is: the point a shot is aimed at. */
export function goalTarget(team, yOffset = 0) {
  return { x: goalLineX(team), y: GOAL_CENTER_Y + yOffset };
}

/**
 * Step the ball one tick. Returns 'goal-home', 'goal-away', or null.
 * The ball bounces off the pitch walls; inside a goal mouth, below the bar,
 * crossing the line is a goal. Above the bar it clatters off the crossbar.
 */
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Lift: z rises with vz, gravity pulls it back down.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= TUNING.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = ball.vz < -90 ? -ball.vz * 0.35 : 0;
    }
  }
  // Rolling friction on a free ball.
  const damp = Math.exp(-TUNING.ballFriction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const r = TUNING.ballRadius;
  const top = PITCH.y + r;
  const bottom = PITCH.y + PITCH.h - r;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * TUNING.ballBounce;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * TUNING.ballBounce;
  }

  const inMouth = Math.abs(ball.y - GOAL_CENTER_Y) < GOAL.mouth / 2 - r;
  const left = PITCH.x + r;
  const right = PITCH.x + PITCH.w - r;
  if (ball.x < left) {
    if (inMouth && ball.z < GOAL.bar) return 'goal-away';
    if (inMouth && ball.z >= GOAL.bar) {
      // Over the bar: off the crossbar, back into play.
      ball.x = left;
      ball.vx = Math.abs(ball.vx) * TUNING.ballBounce;
    } else {
      ball.x = left;
      ball.vx = Math.abs(ball.vx) * TUNING.ballBounce;
    }
  } else if (ball.x > right) {
    if (inMouth && ball.z < GOAL.bar) return 'goal-home';
    if (inMouth && ball.z >= GOAL.bar) {
      ball.x = right;
      ball.vx = -Math.abs(ball.vx) * TUNING.ballBounce;
    } else {
      ball.x = right;
      ball.vx = -Math.abs(ball.vx) * TUNING.ballBounce;
    }
  }
  return null;
}

/** Keep a dribbled ball glued just ahead of its owner. */
export function carryBall(ball, owner) {
  const ahead = 17;
  ball.x = owner.x + Math.cos(owner.facing) * ahead;
  ball.y = owner.y + Math.sin(owner.facing) * ahead;
  ball.z = 0;
  ball.vz = 0;
  const speed = Math.hypot(owner.vx, owner.vy);
  ball.vx = Math.cos(owner.facing) * speed;
  ball.vy = Math.sin(owner.facing) * speed;
}

/**
 * Can `player` trap the free ball right now? The intended receiver of a pass
 * traps quicker balls from further away; a goalkeeper catches hard shots.
 */
export function canTrap(ball, player, intended) {
  const d = dist(ball.x, ball.y, player.x, player.y);
  const speed = Math.hypot(ball.vx, ball.vy);
  const radius = intended ? TUNING.receiverRadius : TUNING.captureRadius;
  const limit = intended ? TUNING.receiverSpeed : TUNING.captureSpeed;
  if (player.role === 'GK') return d < 26 && speed < 950;
  return d < radius && speed < limit;
}
