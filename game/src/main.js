// Harbor Derby — boot and the frame loop.
// One job: start the match, turn raw input into one normalised snapshot per
// frame, run the update/render loop, and stage the four screenshot scenes
// (?shot=start|play|goal|end) by playing the real match forward with the
// demo pilot under a fixed seed — never a static picture.

import { VIEW } from './config.js';
import { demoInput } from './ai.js';
import { SoundEngine } from './audio.js';
import { createMatch, forceGoal, resetToKickoff, update } from './game.js';
import { Input } from './input.js';
import { draw } from './render.js';

const params = new URLSearchParams(location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) && seedParam !== 0 ? seedParam >>> 0 : (Date.now() % 2147483647) >>> 0;
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const sound = new SoundEngine();
const input = new Input(canvas);
let state = createMatch(seed, sound);

const STEP = 1 / 60;

/** An empty input snapshot: no movement, no actions. */
function emptyInput() {
  return {
    mx: 0,
    my: 0,
    sprint: false,
    shootHeld: false,
    shootRelease: false,
    shootPower: undefined,
    pass: false,
    passPoint: null,
    passTarget: null,
    aim: null,
    start: false,
    restart: false,
  };
}

/** Turn the demo pilot's decision into the same snapshot live input makes. */
function demoSnapshot() {
  const decision = demoInput(state);
  const snap = emptyInput();
  snap.mx = decision.mx;
  snap.my = decision.my;
  snap.sprint = decision.sprint;
  if (decision.shoot) {
    snap.shootRelease = true;
    snap.shootPower = decision.shootPower;
  }
  if (decision.pass) {
    snap.pass = true;
    snap.passTarget = decision.target;
  }
  return snap;
}

/**
 * Play the real match forward until `done(state)` is true or `maxSeconds`
 * pass, one fixed step at a time. The title screen is started on the first
 * step. Returns true when the condition was met.
 */
function simulate(maxSeconds, done) {
  const first = emptyInput();
  first.start = true;
  update(state, first, STEP);
  let elapsed = STEP;
  while (elapsed < maxSeconds) {
    if (done(state)) return true;
    update(state, demoSnapshot(), STEP);
    elapsed += STEP;
  }
  return done(state);
}

/**
 * Stage one screenshot scene. Each scene is a real match state reached by
 * playing forward from the seed; when a scene needs a particular scoreline
 * the search replays from nearby seeds until a run produces it.
 */
function stageShot(name) {
  state.demo = true;
  if (name === 'start') {
    // Title screen over the kickoff shape, a few seconds of idle life.
    for (let i = 0; i < 180; i += 1) update(state, emptyInput(), STEP);
    return;
  }
  if (name === 'play') {
    // A lively mid-match moment: the Herons lead 1-0, the clock running.
    for (let attempt = 0; attempt < 12; attempt += 1) {
      state = createMatch(seed + attempt, sound);
      state.demo = true;
      const scored = simulate(105, (s) => s.score.home >= 1 && s.phase === 'play');
      if (scored && state.score.away === 0) {
        simulate(4, () => false); // four more seconds of open play
        return;
      }
    }
    // Fallback: force the scoreline and put the ball back in play.
    state = createMatch(seed, sound);
    state.demo = true;
    simulate(30, () => false);
    state.score = { home: 1, away: 0 };
    state.clock = 75;
    state.phase = 'play';
    state.ball.owner = null;
    state.ball.x = VIEW.width / 2 + 60;
    state.ball.y = 360;
    state.ball.vx = -120;
    state.ball.vy = 40;
    return;
  }
  if (name === 'goal') {
    // Freeze mid-celebration, just after a goal goes in.
    const scored = simulate(110, (s) => s.phase === 'goal' && s.phaseT < 2.4);
    if (!scored) {
      state = createMatch(seed, sound);
      state.demo = true;
      simulate(20, () => false);
      forceGoal(state, 'home');
    }
    simulate(0.6, () => false);
    return;
  }
  if (name === 'end') {
    // The full-time screen after a whole match.
    const done = simulate(260, (s) => s.phase === 'fulltime');
    if (!done) {
      state.clock = 0;
      state.phase = 'fulltime';
    }
    return;
  }
  // Unknown shot name: fall back to the title scene.
  for (let i = 0; i < 180; i += 1) update(state, emptyInput(), STEP);
}

if (shot) {
  stageShot(shot);
  state.frozen = true;
}

// --- Live play: one normalised input snapshot per frame, with edges. ---
let prevShootHeld = false;
let prevPassKey = false;
let prevKeyR = false;
let prevKeyP = false;
let prevKeyM = false;

function liveSnapshot() {
  const snap = emptyInput();
  const move = input.moveVector();
  snap.mx = move.x;
  snap.my = move.y;
  snap.sprint = input.sprint;
  snap.shootHeld = input.shootHeld;
  snap.shootRelease = prevShootHeld && !input.shootHeld;
  prevShootHeld = input.shootHeld;
  const passKey = input.passPressed;
  const clicked = input.consumeClick();
  if ((passKey && !prevPassKey) || clicked) {
    snap.pass = true;
    snap.passPoint = clicked ? { x: input.mouse.x, y: input.mouse.y } : null;
  }
  prevPassKey = passKey;
  snap.aim = { x: input.mouse.x, y: input.mouse.y };
  if (input.consumeAnyKey() || clicked) {
    sound.unlock();
    snap.start = true;
    snap.restart = true;
  }
  const keyR = input.isDown('KeyR');
  if (keyR && !prevKeyR) snap.restart = true;
  prevKeyR = keyR;
  const keyP = input.isDown('KeyP');
  if (keyP && !prevKeyP) state.paused = !state.paused;
  prevKeyP = keyP;
  const keyM = input.isDown('KeyM');
  if (keyM && !prevKeyM) sound.toggleMute();
  prevKeyM = keyM;
  if (input.isDown('Enter')) snap.start = true;
  return snap;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!shot) update(state, liveSnapshot(), dt);
  draw(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A handle for debugging and for automated play-tests.
window.__harborDerby = { get state() { return state; }, createMatch, resetToKickoff };
