// Keyboard, mouse and touch, translated into the two things the game
// understands: a held walking direction (plus sprint) and discrete actions.
// Clicks are reported in canvas coordinates; main.js decides whether one
// landed on a button or on charted ground worth strolling to.

import { DIRECTIONS, VIEW } from './config.js';

const KEY_DIRECTIONS = {
  ArrowUp: DIRECTIONS[0], KeyW: DIRECTIONS[0],
  ArrowRight: DIRECTIONS[1], KeyD: DIRECTIONS[1],
  ArrowDown: DIRECTIONS[2], KeyS: DIRECTIONS[2],
  ArrowLeft: DIRECTIONS[3], KeyA: DIRECTIONS[3],
};

const KEY_ACTIONS = {
  KeyC: 'chalk',
  KeyF: 'flare',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  Enter: 'confirm',
  Space: 'confirm',
};

export class Input {
  constructor(canvas, { onAction, onClick }) {
    this.canvas = canvas;
    this.onAction = onAction;
    this.onClick = onClick;
    this.held = [];
    this.sprint = false;
    this.touchStart = null;

    window.addEventListener('keydown', (event) => {
      const direction = KEY_DIRECTIONS[event.code];
      if (direction) {
        event.preventDefault();
        if (!this.held.includes(direction)) this.held.push(direction);
        return;
      }
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
        this.sprint = true;
        return;
      }
      const action = KEY_ACTIONS[event.code];
      if (action && !event.repeat) {
        if (action === 'confirm') event.preventDefault();
        this.onAction(action);
      }
    });
    window.addEventListener('keyup', (event) => {
      const direction = KEY_DIRECTIONS[event.code];
      if (direction) this.held = this.held.filter((held) => held !== direction);
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') this.sprint = false;
    });
    window.addEventListener('blur', () => {
      this.held = [];
      this.sprint = false;
    });

    canvas.addEventListener('pointerdown', (event) => {
      const point = this.canvasPoint(event);
      this.touchStart = point;
      this.onClick(point.x, point.y, 'down');
    });
    canvas.addEventListener('pointerup', (event) => {
      const point = this.canvasPoint(event);
      if (this.touchStart) {
        const dx = point.x - this.touchStart.x;
        const dy = point.y - this.touchStart.y;
        if (Math.hypot(dx, dy) > 42) {
          // A swipe is a step: walk that way until the next tap or key.
          const direction = Math.abs(dx) > Math.abs(dy)
            ? (dx > 0 ? DIRECTIONS[1] : DIRECTIONS[3])
            : (dy > 0 ? DIRECTIONS[2] : DIRECTIONS[0]);
          this.held = [direction];
          window.setTimeout(() => {
            this.held = this.held.filter((held) => held !== direction);
          }, 650);
        }
      }
      this.touchStart = null;
    });
  }

  canvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  snapshot() {
    return {
      direction: this.held.length > 0 ? this.held[this.held.length - 1] : null,
      sprint: this.sprint,
    };
  }
}
