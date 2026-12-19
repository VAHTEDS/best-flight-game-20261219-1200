// Keyboard + mouse input. Held keys live in `keys`; one-shot presses queue in
// `pressed` and are drained by the game loop each frame. Mouse position steers
// when mouse-steer is on (M), and a click is reported for menus / cargo drop.

export const keys = new Set();
export const pressed = new Set();
export const mouse = { x: 640, y: 360, down: false, clicked: false, movedAt: -9, steer: false };

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE',
]);

export function initInput(canvas, onFirstGesture) {
  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) { keys.add(e.code); pressed.add(e.code); }
    onFirstGesture();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) / r.width * 1280;
    mouse.y = (e.clientY - r.top) / r.height * 720;
  };
  canvas.addEventListener('mousemove', (e) => { toCanvas(e); mouse.movedAt = performance.now() / 1000; });
  canvas.addEventListener('mousedown', (e) => {
    toCanvas(e); mouse.down = true; mouse.clicked = true; onFirstGesture();
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    pressed.add(e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
  }, { passive: false });
}

export const held = (...codes) => codes.some((c) => keys.has(c));
export function drainPressed() {
  const out = new Set(pressed);
  pressed.clear();
  const clicked = mouse.clicked;
  mouse.clicked = false;
  return { pressed: out, clicked };
}
