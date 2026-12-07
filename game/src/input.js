// Harbor Derby — keyboard and mouse.
// One job: turn raw key and pointer events into one clean input snapshot per
// frame: a movement vector, sprint, a charged shot, a pass, and clicks. The
// game never reads events directly; it reads this.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, down: false };
    this._clickQueued = false;
    this._anyKey = false;
    this._anyKeyPressed = false;
    this._wire();
  }

  _wire() {
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) {
        this.keys.add(event.code);
        this._anyKey = true;
        this._anyKeyPressed = true;
      }
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
    });
    this.canvas.addEventListener('pointermove', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
      this.mouse.y = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
    });
    this.canvas.addEventListener('pointerdown', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
      this.mouse.y = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
      this.mouse.down = true;
      this._clickQueued = true;
      this._anyKeyPressed = true;
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
    });
  }

  isDown(code) {
    return this.keys.has(code);
  }

  /** True once after any key press or canvas click; consumed by the caller. */
  consumeAnyKey() {
    const hit = this._anyKeyPressed;
    this._anyKeyPressed = false;
    return hit;
  }

  /** True once after a canvas click; consumed by the caller. */
  consumeClick() {
    const hit = this._clickQueued;
    this._clickQueued = false;
    return hit;
  }

  /** Movement vector from WASD or the arrow keys, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) y -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  get sprint() {
    return this.isDown('ShiftLeft') || this.isDown('ShiftRight');
  }

  get shootHeld() {
    return this.isDown('Space');
  }

  /** Edge-triggered actions, consumed once per press. */
  get passPressed() {
    return this.isDown('KeyX') || this.isDown('KeyC');
  }
}
