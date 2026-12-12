// Keyboard and mouse input. Held keys become a movement intent each frame;
// discrete presses are queued as named actions for main.js to interpret per mode.

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

const ACTION_KEYS = {
  Enter: 'confirm',
  Space: 'confirm',
  KeyC: 'chalk',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
};

export function createInput(canvas, onClick) {
  const held = new Set();
  const queue = [];
  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    const action = ACTION_KEYS[event.code];
    if (action) queue.push(action);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    onClick(x, y, event.button);
  });
  return {
    intent() {
      let dx = 0;
      let dy = 0;
      for (const code of held) {
        const move = MOVE_KEYS[code];
        if (move) { dx += move[0]; dy += move[1]; }
      }
      return { dx, dy, sprint: held.has('ShiftLeft') || held.has('ShiftRight') };
    },
    drainActions() {
      const actions = queue.slice();
      queue.length = 0;
      return actions;
    },
  };
}
