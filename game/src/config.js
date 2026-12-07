// Harbor Derby — tuning constants and pitch geometry.
// One job: every number the rest of the game agrees on lives here.

export const VIEW = { width: 1280, height: 720 };

// The pitch sits between two crowd stands; the scoreboard floats over the top stand.
export const PITCH = { x: 96, y: 104, w: 1088, h: 512 };
export const STAND_TOP = { y: 0, h: 84 };
export const STAND_BOTTOM = { y: 632, h: 88 };
export const BOARD_TOP = { y: 84, h: 20 };
export const BOARD_BOTTOM = { y: 616, h: 16 };

// Goal mouths: centred on the pitch's middle line, opening onto the pitch ends.
export const GOAL = { mouth: 150, depth: 26, bar: 30 };
export const GOAL_CENTER_Y = PITCH.y + PITCH.h / 2;

export const MATCH_SECONDS = 120; // a two-minute match
export const GOAL_CELEBRATION_SECONDS = 3.0;
export const KICKOFF_COUNTDOWN_SECONDS = 1.2;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Harbor Herons',
    short: 'HERONS',
    abbr: 'HER',
    color: '#12b5a5',
    dark: '#0a7d74',
    trim: '#eafffa',
    attack: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'Ember Foxes',
    short: 'FOXES',
    abbr: 'FOX',
    color: '#f2622e',
    dark: '#b23c14',
    trim: '#fff3ea',
    attack: -1, // attacks the left-hand goal
  },
};

export const TUNING = {
  playerRadius: 13,
  ballRadius: 7,
  // Movement, pixels per second.
  walkSpeed: 205,
  sprintSpeed: 292,
  tiredSpeed: 152,
  dribbleSpeed: 188, // with the ball you run slower than a defender chasing you
  dribbleSprint: 258,
  goalkeeperSpeed: 225,
  diveSpeed: 395,
  accel: 11, // how fast velocity chases the wanted velocity
  // Ball.
  ballFriction: 1.05, // exponential damping per second while rolling free
  ballBounce: 0.55, // wall bounce keeps this much speed
  passSpeed: 560,
  passSpeedPerPx: 1.6,
  maxPassSpeed: 740,
  shotMinSpeed: 720,
  shotMaxSpeed: 1160,
  shotLift: 300, // vertical speed of a full-power shot (the ball "rises")
  gravity: 540,
  captureRadius: 21,
  captureSpeed: 660, // a free ball faster than this cannot be trapped
  receiverRadius: 27, // the intended pass receiver traps even quicker balls
  receiverSpeed: 860,
  // Stamina (0-100).
  staminaMax: 100,
  sprintDrain: 24,
  tackleCost: 9,
  staminaRegen: 11,
  staminaRegenIdle: 16,
  tiredBelow: 25,
  // Tackling and pressing.
  tackleRange: 30,
  tackleCooldown: 1.4,
  tackleFailCooldown: 0.9,
  tackleSuccess: 0.55,
  staggerSeconds: 0.3,
  pressRadius: 340, // opponents this far from the carrier join the press
  // AI shooting.
  shootRange: 300,
  shootPowerMin: 0.55,
  passWhenPressedWithin: 36,
  // Crowd.
  crowdCount: 640,
};

export const CONTROLS_TEXT =
  'WASD / Arrows move · SPACE hold to charge, release to shoot · X or CLICK to pass · SHIFT sprint · M mute · P pause · R restart';
