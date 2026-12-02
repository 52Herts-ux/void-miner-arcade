// VOID MINER — keyboard and mouse state.
//
// The game reads this module once per frame. Keys are tracked by their
// physical code (KeyW, ArrowUp, ...) so layouts do not matter. The mouse
// steers the drone toward the pointer while it moves and fires while the
// button is held; the keyboard always works alongside it.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, active: false, movedAt: 0 };

  function keyDown(event) {
    // Space and the arrows scroll the page in a browser; the game owns them.
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    keys.add(event.code);
  }

  function keyUp(event) {
    keys.delete(event.code);
  }

  function blur() {
    // A lost window must not leave a thrust key stuck on.
    keys.clear();
    mouse.down = false;
  }

  function pointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    mouse.active = true;
    mouse.movedAt = performance.now();
  }

  function pointerDown(event) {
    pointerMove(event);
    if (event.button === 0) mouse.down = true;
  }

  function pointerUp(event) {
    if (event.button === 0) mouse.down = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', blur);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerdown', pointerDown);
  window.addEventListener('pointerup', pointerUp);

  // Thrust as a unit vector from the held movement keys, or null.
  function thrustVector() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (x === 0 && y === 0) return null;
    const length = Math.hypot(x, y);
    return { x: x / length, y: y / length };
  }

  return {
    // True while any fire control is held: Space, or the mouse button.
    get firing() {
      return keys.has('Space') || mouse.down;
    },
    // True on the frame a restart key is pressed (handled by the caller
    // through consumeRestart so one press restarts exactly once).
    get thrust() {
      return thrustVector();
    },
    get mouse() {
      return mouse;
    },
    isDown(code) {
      return keys.has(code);
    },
    consume(code) {
      if (!keys.has(code)) return false;
      keys.delete(code);
      return true;
    },
  };
}
