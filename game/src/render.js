// Harbor Derby — everything the eye sees.
// One job: draw the match from state, nothing else. Pitch, stands and crowd,
// goals and nets, players and ball, scoreboard and clock, and the title,
// goal and full-time screens. No game logic lives here.

import { BOARD_BOTTOM, BOARD_TOP, CONTROLS_TEXT, GOAL, GOAL_CENTER_Y, PITCH, STAND_BOTTOM, STAND_TOP, TEAMS, TUNING, VIEW } from './config.js';
import { clockText } from './game.js';

const LINE = 'rgba(255,255,255,0.92)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, state) {
  // Surround: deep green, darker than the pitch.
  ctx.fillStyle = '#0a2e16';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Crowd: seeded dots that bounce with the cheer level.
  const bounce = 0.6 + state.cheer * 7;
  for (const fan of state.crowd) {
    const bob = Math.sin(state.time * 7 + fan.phase) * bounce * state.cheer;
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y + bob * 0.4, fan.size, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stand shading: a darker band at the back of each stand.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, STAND_TOP.y, VIEW.width, 10);
  ctx.fillRect(0, STAND_BOTTOM.y + STAND_BOTTOM.h - 10, VIEW.width, 10);
}

function drawBoards(ctx) {
  const boards = [
    { text: 'HARBOR DERBY', color: '#12b5a5' },
    { text: 'MAKE.FUN', color: '#f5d76e' },
    { text: 'HERONS · EST. 2026', color: '#ecf0f1' },
    { text: 'EMBER FOXES', color: '#f2622e' },
    { text: 'HARBOR DERBY', color: '#12b5a5' },
    { text: 'MAKE.FUN', color: '#f5d76e' },
  ];
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const drawRow = (y, h) => {
    const seg = VIEW.width / boards.length;
    boards.forEach((board, i) => {
      ctx.fillStyle = i % 2 === 0 ? '#0d1f14' : '#12291a';
      ctx.fillRect(i * seg, y, seg, h);
      ctx.fillStyle = board.color;
      ctx.fillText(board.text, i * seg + seg / 2, y + h / 2 + 0.5);
    });
  };
  drawRow(BOARD_TOP.y, BOARD_TOP.h);
  drawRow(BOARD_BOTTOM.y, BOARD_BOTTOM.h);
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 11;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2.5;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, GOAL_CENTER_Y, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = LINE;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, GOAL_CENTER_Y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.y + 92, 150, PITCH.h - 184);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), GOAL_CENTER_Y - 92, 62, 184);
    // Penalty spot and arc.
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, GOAL_CENTER_Y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, GOAL_CENTER_Y, 62, side === 0 ? -Math.PI / 3.1 : Math.PI - Math.PI / 3.1, side === 0 ? Math.PI / 3.1 : Math.PI + Math.PI / 3.1);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, start] of [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI],
    [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, start, start + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  // side: 'home' goal on the left, 'away' goal on the right.
  const x0 = side === 'home' ? PITCH.x : PITCH.x + PITCH.w;
  const dir = side === 'home' ? -1 : 1;
  const top = GOAL_CENTER_Y - GOAL.mouth / 2;
  const depth = GOAL.depth;
  // Net: a pale mesh box behind the line.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(x0, x0 + dir * depth), top, depth, GOAL.mouth);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i += 1) {
    const gx = x0 + dir * (depth * i) / 4;
    ctx.beginPath();
    ctx.moveTo(gx, top);
    ctx.lineTo(gx, top + GOAL.mouth);
    ctx.stroke();
  }
  for (let i = 1; i < 6; i += 1) {
    const gy = top + (GOAL.mouth * i) / 6;
    ctx.beginPath();
    ctx.moveTo(x0, gy);
    ctx.lineTo(x0 + dir * depth, gy);
    ctx.stroke();
  }
  // Posts and crossbar: white, thicker than the pitch lines.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(x0 + dir * depth, top);
  ctx.lineTo(x0 + dir * depth, top + GOAL.mouth);
  ctx.lineTo(x0, top + GOAL.mouth);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

function drawPlayer(ctx, state, player, index) {
  const team = TEAMS[player.team];
  const isControlled = index === state.controlledIndex && state.phase !== 'title';
  const r = TUNING.playerRadius;
  // Drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + 4, r, r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled player: a gold ring and a marker above.
  if (isControlled) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    const bob = Math.sin(state.time * 5) * 2;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - r - 12 + bob);
    ctx.lineTo(player.x - 6, player.y - r - 20 + bob);
    ctx.lineTo(player.x + 6, player.y - r - 20 + bob);
    ctx.closePath();
    ctx.fill();
  }
  // Kit: a filled circle, a darker ring, and the shirt number.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(player.x, player.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = team.trim;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 0.5);
  // Facing tick: a short nose showing which way the player runs.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(player.x + Math.cos(player.facing) * (r - 2), player.y + Math.sin(player.facing) * (r - 2));
  ctx.lineTo(player.x + Math.cos(player.facing) * (r + 5), player.y + Math.sin(player.facing) * (r + 5));
  ctx.stroke();
  // Stamina: a small bar over every player, red when tired; the controlled
  // player's bar is wider and labelled.
  const w = isControlled ? 34 : 24;
  const bx = player.x - w / 2;
  const by = player.y - r - (isControlled ? 26 : 9);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(bx - 1, by - 1, w + 2, 5);
  ctx.fillStyle = player.stamina < TUNING.tiredBelow ? '#e74c3c' : '#7ee787';
  ctx.fillRect(bx, by, w * (player.stamina / TUNING.staminaMax), 3);
  if (isControlled) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.fillText('YOU', player.x, by - 8);
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  // Trail when the ball is travelling fast.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 380) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  // Ground shadow stays on the pitch; the ball lifts above it on big shots.
  const z = ball.z;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 3, TUNING.ballRadius + 2 - Math.min(3, z * 0.05), 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, TUNING.ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Patches so the ball still reads at speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x - 2, by - 2, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + 3, by + 2, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.min(1, c.life);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, state) {
  const cx = VIEW.width / 2;
  const w = 430;
  const h = 46;
  const x = cx - w / 2;
  const y = 12;
  ctx.fillStyle = 'rgba(6,18,12,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Team blocks with their colours.
  ctx.fillStyle = TEAMS.home.color;
  roundRect(ctx, x + 6, y + 7, 118, h - 14, 6);
  ctx.fill();
  ctx.fillStyle = TEAMS.away.color;
  roundRect(ctx, x + w - 124, y + 7, 118, h - 14, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HERONS', x + 65, y + h / 2 + 1);
  ctx.fillText('FOXES', x + w - 65, y + h / 2 + 1);
  // Score and clock in the middle.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${state.score.home} : ${state.score.away}`, cx, y + 16);
  ctx.fillStyle = state.clock <= 10 && state.phase === 'play' ? '#ff6b5e' : '#ffd94d';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(state.phase === 'fulltime' ? 'FULL TIME' : clockText(state), cx, y + 36);
  // Match label above the board.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillText('HARBOR DERBY · 2:00 MATCH', cx, y - 6 + 2);
}

function drawPowerBar(ctx, state) {
  if (state.charge <= 0.02 || state.phase !== 'play') return;
  const me = state.players[state.controlledIndex];
  if (!me || state.ball.owner !== me) return;
  const w = 90;
  const x = me.x - w / 2;
  const y = me.y - 52;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 2, y - 2, w + 4, 12, 5);
  ctx.fill();
  ctx.fillStyle = state.charge > 0.75 ? '#ff5a3c' : state.charge > 0.4 ? '#ffb02e' : '#7ee787';
  roundRect(ctx, x, y, w * state.charge, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHOT POWER', me.x, y - 8);
}

function drawCenterMessage(ctx, state) {
  if (state.messageT <= 0 || !state.message) return;
  const alpha = Math.min(1, state.messageT * 2);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 12;
  ctx.fillText(state.message, VIEW.width / 2, 300);
  ctx.restore();
}

function drawGoalBanner(ctx, state) {
  if (state.phase !== 'goal') return;
  const team = TEAMS[state.goalTeam];
  const pop = 1 + Math.max(0, 0.25 - state.phaseT) * 0.4;
  const cx = VIEW.width / 2;
  ctx.save();
  ctx.translate(cx, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(6,18,12,0.82)';
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.fill();
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = team.color;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -12);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(`${team.name} score — ${state.score.home} : ${state.score.away}`, 0, 34);
  ctx.restore();
}

function drawHelpLine(ctx, state) {
  ctx.fillStyle = 'rgba(6,18,12,0.72)';
  roundRect(ctx, VIEW.width / 2 - 430, VIEW.height - 26, 860, 20, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(CONTROLS_TEXT, VIEW.width / 2, VIEW.height - 16);
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(4,20,12,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('M A K E . F U N   P R E S E N T S', VIEW.width / 2, 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.fillText('HARBOR DERBY', VIEW.width / 2, 178);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#bfe9d8';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Five-a-side soccer on the harbor pitch — first to the final whistle wins.', VIEW.width / 2, 232);
  // Team cards.
  for (const [i, key] of ['home', 'away'].entries()) {
    const team = TEAMS[key];
    const x = VIEW.width / 2 + (i === 0 ? -330 : 30);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, 268, 300, 92, 14);
    ctx.fill();
    ctx.strokeStyle = team.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(x + 46, 314, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.trim;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('9', x + 46, 315);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(team.name, x + 84, 300);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(i === 0 ? 'You play this side · Teal' : 'The rivals · Burnt orange', x + 84, 330);
    ctx.textAlign = 'center';
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('WASD / Arrows — move      SPACE — hold to charge, release to shoot', VIEW.width / 2, 408);
  ctx.fillText('X or CLICK — pass      SHIFT — sprint      M — mute      P — pause', VIEW.width / 2, 436);
  const pulse = 0.65 + Math.sin(state.time * 4) * 0.35;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO KICK OFF', VIEW.width / 2, 500);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Two-minute match · Pass, press, shoot — and mind your stamina.', VIEW.width / 2, 548);
}

function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(4,20,12,0.8)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const { home, away } = state.score;
  const result =
    home > away ? 'THE HERONS WIN THE DERBY!' : home < away ? 'THE FOXES TAKE THE DERBY.' : 'A DERBY DRAW — HONOURS EVEN.';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, 178);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 88px system-ui, sans-serif';
  ctx.fillText(`${home}  —  ${away}`, VIEW.width / 2, 258);
  ctx.fillStyle = '#bfe9d8';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(result, VIEW.width / 2, 330);
  ctx.fillStyle = '#ffffff';
  ctx.font = '17px system-ui, sans-serif';
  const s = state.stats;
  ctx.fillText(
    `Shots  Herons ${s.shots.home} · Foxes ${s.shots.away}      Passes  Herons ${s.passes.home} · Foxes ${s.passes.away}      Tackles  Herons ${s.tackles.home} · Foxes ${s.tackles.away}`,
    VIEW.width / 2,
    392,
  );
  const pulse = 0.65 + Math.sin(state.time * 4) * 0.35;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('PRESS R TO PLAY AGAIN', VIEW.width / 2, 462);
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4,20,12,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 44);
}

/** Draw one frame of the match. */
export function draw(ctx, state) {
  drawStands(ctx, state);
  drawBoards(ctx);
  drawPitch(ctx);
  drawGoal(ctx, 'home');
  drawGoal(ctx, 'away');
  state.players.forEach((player, i) => drawPlayer(ctx, state, player, i));
  drawBall(ctx, state);
  drawConfetti(ctx, state);
  drawScoreboard(ctx, state);
  drawPowerBar(ctx, state);
  drawCenterMessage(ctx, state);
  drawGoalBanner(ctx, state);
  drawHelpLine(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
  if (state.paused) drawPaused(ctx);
}
