// Keyboard and mouse state, kept in one place. The game reads keys by
// name each step; the main loop clears the "pressed this frame" set after
// every update so a tap fires exactly once.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.mousePressed = false;
    this.canvas = canvas;
    this.anyKey = false;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      this.keys.add(key);
      this.pressed.add(key);
      this.anyKey = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        event.preventDefault();
      }
    });
    window.addEventListener('keyup', (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      this.keys.delete(key);
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      this.mouseDown = true;
      this.mousePressed = true;
      this.anyKey = true;
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  down(key) {
    return this.keys.has(key);
  }

  hit(key) {
    return this.pressed.has(key);
  }

  /** Movement vector from WASD / arrows, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('a') || this.down('ArrowLeft')) x -= 1;
    if (this.down('d') || this.down('ArrowRight')) x += 1;
    if (this.down('w') || this.down('ArrowUp')) y -= 1;
    if (this.down('s') || this.down('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.sqrt(2);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  endFrame() {
    this.pressed.clear();
    this.mousePressed = false;
    this.anyKey = false;
  }

  /** Clear edge-triggered input (taps) once they have been consumed by the
   * first simulation step of a frame, so one tap cannot fire once per step. */
  clearPressed() {
    this.pressed.clear();
    this.mousePressed = false;
  }

  /** Used by the screenshot staging to steer the game without a keyboard. */
  injectMove(x, y) {
    this._injected = { x, y };
  }

  injectedMove() {
    const v = this._injected || { x: 0, y: 0 };
    this._injected = { x: 0, y: 0 };
    return v;
  }
}
