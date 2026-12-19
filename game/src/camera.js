// Chase / cockpit camera: builds an orthonormal basis from heading + pitch and
// projects world points (x east, y up, z south, metres) onto the 1280x720 canvas.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export function makeCamera(px, py, pz, heading, pitch, cockpit) {
  const back = cockpit ? 0 : 30;
  const lift = cockpit ? 1.6 : 9.5;
  const fx = Math.sin(heading), fz = -Math.cos(heading);
  const cam = {
    x: px - fx * back, y: py + lift, z: pz - fz * back,
    heading, pitch, cockpit: !!cockpit,
    cx: VIEW_W / 2, cy: VIEW_H * (cockpit ? 0.46 : 0.44),
    focal: VIEW_H * 1.02,
  };
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  cam.fwd = { x: fx * cp, y: sp, z: fz * cp };
  cam.right = { x: Math.cos(heading), y: 0, z: Math.sin(heading) };
  // up = right x fwd
  cam.up = {
    x: cam.right.y * cam.fwd.z - cam.right.z * cam.fwd.y,
    y: cam.right.z * cam.fwd.x - cam.right.x * cam.fwd.z,
    z: cam.right.x * cam.fwd.y - cam.right.y * cam.fwd.x,
  };
  return cam;
}

// Project a world point. Returns {x, y, z (depth), s (px per metre)} or null if behind.
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const depth = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (depth < 2) return null;
  const rx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const uy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return {
    x: cam.cx + (rx / depth) * cam.focal,
    y: cam.cy - (uy / depth) * cam.focal,
    z: depth,
    s: cam.focal / depth,
  };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export const bearingOf = (dx, dz) => Math.atan2(dx, -dz); // 0 = north, + = east
export const headingDeg = (h) => ((Math.round(h * 180 / Math.PI) % 360) + 360) % 360;
export const compassName = (deg) =>
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
