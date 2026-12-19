// The island of Amber Coast: a seeded heightmap (value-noise fbm over an
// island mask, flattened at the airfield, village and meadow) rendered as a
// voxel-space column raycast at half resolution, then upscaled for a soft,
// painterly look. Scenery (runway, houses, lighthouse, boat, trees, clouds)
// is projected and drawn as flat-shaded polygons / billboards on top.

import { project, clamp, lerp } from './camera.js';

export const SEA = 0;
export const RUNWAY = { x: -950, z0: 350, z1: 1550, halfW: 24, elev: 16, heading: 0 };
export const PLACES = {
  airfield: { x: -950, z: 950, name: 'Amber Field' },
  village: { x: 1250, z: 750, name: 'Port Amber' },
  lighthouse: { x: 2350, z: -1250, name: 'Gull Rock Light' },
  meadow: { x: 650, z: -650, name: 'Kestrel Meadow' },
  boat: { x: 3050, z: 250, name: 'FV Marigold' },
  peak: { x: -2200, z: -1800, name: 'Mount Saffron' },
};

// ---- deterministic noise ----------------------------------------------------
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return lerp(
    lerp(hash2(ix, iz), hash2(ix + 1, iz), sx),
    lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), sx), sz);
}
function fbm(x, z, oct) {
  let sum = 0, amp = 0.55, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * valueNoise(x, z); norm += amp;
    x = x * 2.03 + 17.3; z = z * 2.03 - 9.1; amp *= 0.52;
  }
  return sum / norm;
}
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (x, z, cx, cz, r) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));

// ---- height field -------------------------------------------------------------
export function heightAt(x, z) {
  const d = Math.sqrt((x / 4400) ** 2 + (z / 3700) ** 2);
  const mask = smooth(1.18, 0.5, d);
  let h = -34 + mask * (26
    + 210 * Math.pow(fbm(x * 0.00032 + 3.1, z * 0.00032 - 1.4, 4), 1.35)
    + 95 * Math.pow(fbm(x * 0.00115 - 6.2, z * 0.00115 + 2.8, 3), 2));
  h += 330 * gauss(x, z, PLACES.peak.x, PLACES.peak.z, 950);      // Mount Saffron
  h += 120 * gauss(x, z, 1500, -1900, 800);                        // north ridge
  h += 70 * gauss(x, z, -2600, 900, 900);                          // west headland
  // Flattened pads: runway strip, village, cargo meadow, lighthouse rock.
  const rz = clamp(z, RUNWAY.z0 - 160, RUNWAY.z1 + 160);
  const rDist = Math.hypot(x - RUNWAY.x, z - rz);
  h = lerp(RUNWAY.elev, h, smooth(85, 330, rDist));
  h = lerp(20, h, smooth(200, 480, Math.hypot(x - PLACES.village.x, z - PLACES.village.z)));
  h = lerp(52, h, smooth(150, 420, Math.hypot(x - PLACES.meadow.x, z - PLACES.meadow.z)));
  h = lerp(24, h, smooth(90, 300, Math.hypot(x - PLACES.lighthouse.x, z - PLACES.lighthouse.z)));
  return h;
}

// Precomputed grid for the raycaster: heights + packed RGB colours.
const GRID = 512, WORLD = 12400, CELL = WORLD / GRID;
const heights = new Float32Array(GRID * GRID);
const colours = new Uint32Array(GRID * GRID);
const pack = (r, g, b) => ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);

function biomeColour(x, z, h, slope) {
  const n = fbm(x * 0.004 + 9, z * 0.004 - 4, 3);
  const forest = fbm(x * 0.0009 - 2, z * 0.0009 + 7, 3);
  let r, g, b;
  if (h < -14) { r = 24; g = 84; b = 116; }                        // deep sea
  else if (h < -3) { r = 38; g = 128; b = 148; }                   // shallows
  else if (h < 3.5) { r = 232; g = 199; b = 146; }                 // sand
  else if (h < 130 && forest > 0.52) { r = 52; g = 102; b = 58; }  // pine forest
  else if (h < 165) { r = 82 + n * 40; g = 132 + n * 36; b = 58; }// meadow grass
  else if (h < 300) { r = 126 + n * 38; g = 124 + n * 28; b = 66; }// dry upland
  else { r = 146; g = 118; b = 104; }                              // bare rock
  if (slope > 0.85 && h > 6) { r = 138; g = 112; b = 96; }         // cliffs
  if (h > 430) { r = 238; g = 226; b = 214; }                      // pale summit
  // Golden-hour shading: sun low in the west, warm bounce from the east.
  const shade = clamp(0.78 + slope * 0.5, 0.55, 1.22);
  return pack(clamp(r * shade * 1.06, 0, 255), clamp(g * shade * 0.97, 0, 255), clamp(b * shade * 0.86, 0, 255));
}

export function buildWorld() {
  for (let gz = 0; gz < GRID; gz++) {
    for (let gx = 0; gx < GRID; gx++) {
      const x = -WORLD / 2 + gx * CELL, z = -WORLD / 2 + gz * CELL;
      const h = heightAt(x, z);
      heights[gz * GRID + gx] = h;
      const e = 26;
      const sx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
      const sz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
      const slope = clamp(-sx * 0.9 + sz * 0.25, -1.4, 1.4); // west faces lit
      colours[gz * GRID + gx] = biomeColour(x, z, h, Math.abs(sx) + Math.abs(sz) > 0.9 ? 1 : slope);
    }
  }
  scatterScenery();
}

function gridSample(x, z) {
  const gx = clamp(Math.floor((x + WORLD / 2) / CELL), 0, GRID - 1);
  const gz = clamp(Math.floor((z + WORLD / 2) / CELL), 0, GRID - 1);
  const i = gz * GRID + gx;
  return { h: heights[i], c: colours[i] };
}
export const onRunway = (x, z) =>
  Math.abs(x - RUNWAY.x) < RUNWAY.halfW + 6 && z > RUNWAY.z0 - 30 && z < RUNWAY.z1 + 30;

// ---- scattered scenery (seeded, same island every flight) -------------------
function mulberry(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const TREES = [], HOUSES = [], CLOUDS = [], BOATS = [];
function scatterScenery() {
  const rnd = mulberry(20261219);
  for (let i = 0; i < 5200 && TREES.length < 2400; i++) {
    const x = (rnd() * 2 - 1) * 4200, z = (rnd() * 2 - 1) * 3500;
    const h = heightAt(x, z);
    if (h < 10 || h > 210 || onRunway(x, z)) continue;
    if (Math.hypot(x - PLACES.village.x, z - PLACES.village.z) < 240) continue;
    if (Math.hypot(x - PLACES.meadow.x, z - PLACES.meadow.z) < 170) continue;
    TREES.push({ x, z, h, s: 7 + rnd() * 8, tone: rnd() });
  }
  const wall = ['#f3e2c2', '#e8b4a0', '#f6efe0', '#d9e2e8', '#eecfa8'];
  const roof = ['#a34a38', '#7d4a3a', '#b45f41', '#5d6e7a'];
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, r = 40 + rnd() * 210;
    const x = PLACES.village.x + Math.cos(a) * r, z = PLACES.village.z + Math.sin(a) * r * 0.8;
    HOUSES.push({ x, z, h: heightAt(x, z), w: 14 + rnd() * 12, d: 12 + rnd() * 10,
      ht: 9 + rnd() * 7, rot: rnd() * Math.PI, wall: wall[i % wall.length], roof: roof[i % roof.length] });
  }
  // A few farmsteads inland + harbour sheds.
  for (const [x, z] of [[-300, 300], [200, 1100], [-1700, -400], [900, -150], [1750, 1050]]) {
    HOUSES.push({ x, z, h: heightAt(x, z), w: 20, d: 14, ht: 10, rot: rnd() * 3,
      wall: '#f3e2c2', roof: '#a34a38' });
  }
  for (let i = 0; i < 42; i++) {
    CLOUDS.push({ x: (rnd() * 2 - 1) * 6500, y: 620 + rnd() * 420, z: (rnd() * 2 - 1) * 6500,
      s: 260 + rnd() * 420, drift: 2 + rnd() * 3 });
  }
  BOATS.push({ x: PLACES.boat.x, z: PLACES.boat.z, rot: 0.7, main: true });
  BOATS.push({ x: 2650, z: 1150, rot: -0.4 }, { x: -3400, z: 300, rot: 1.9 }, { x: 400, z: 3300, rot: 2.8 });
}

// ---- sky ----------------------------------------------------------------------
export function drawSky(ctx, cam, time) {
  const horizonY = cam.cy + Math.tan(-cam.pitch) * cam.focal * 0.92;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizonY + 160));
  grad.addColorStop(0, '#3d6ea5'); grad.addColorStop(0.38, '#7fb0cf');
  grad.addColorStop(0.68, '#f2c184'); grad.addColorStop(0.92, '#ffb26b');
  grad.addColorStop(1, '#ff9d5c');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1280, 720);
  // Sun low in the west-northwest, with a warm halo.
  const sun = project(cam, cam.x - 9000, cam.y + 1150, cam.z - 5200);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 340);
    glow.addColorStop(0, 'rgba(255,236,190,0.95)');
    glow.addColorStop(0.18, 'rgba(255,196,120,0.55)');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(sun.x - 340, sun.y - 340, 680, 680);
    ctx.fillStyle = '#fff3d0';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, 7); ctx.fill();
  }
  return horizonY;
}

// ---- voxel-space terrain raycast (half resolution, upscaled) -----------------
const off = typeof document !== 'undefined' ? document.createElement('canvas') : null;
if (off) { off.width = 640; off.height = 360; }
const fogCache = new Map();
function fogColour(packed, fogStep) {
  const key = (packed << 3) | fogStep;
  let css = fogCache.get(key);
  if (!css) {
    const t = fogStep / 7 * 0.6;
    const r = lerp((packed >> 16) & 255, 250, t) | 0;
    const g = lerp((packed >> 8) & 255, 183, t) | 0;
    const b = lerp(packed & 255, 128, t) | 0;
    css = `rgb(${r},${g},${b})`;
    fogCache.set(key, css);
  }
  return css;
}

export function drawTerrain(ctx, cam, time) {
  const octx = off.getContext('2d');
  const W = 640, H = 360, focal = cam.focal / 2, cx = W / 2, cy = cam.cy / 2;
  octx.clearRect(0, 0, W, H);
  const yBuffer = new Float32Array(W).fill(H);
  for (let sx = 0; sx < W; sx += 2) {
    const ang = cam.heading + Math.atan((sx - cx) / focal);
    const dx = Math.sin(ang), dz = -Math.cos(ang);
    let dist = 24, prevY = H, drawnY = H;
    while (dist < 6000) {
      const x = cam.x + dx * dist, z = cam.z + dz * dist;
      const gx = clamp(Math.floor((x + WORLD / 2) / CELL), 0, GRID - 1);
      const gz = clamp(Math.floor((z + WORLD / 2) / CELL), 0, GRID - 1);
      const gi = gz * GRID + gx;
      const sampleH = heights[gi];
      const hgt = Math.max(sampleH, 0);
      // Project this ground point with the camera pitch.
      const relY = hgt - cam.y;
      const along = dist * Math.cos(cam.pitch) + relY * Math.sin(cam.pitch);
      if (along > 4) {
        const up = -dist * Math.sin(cam.pitch) + relY * Math.cos(cam.pitch);
        const screenY = cy - (up / along) * focal;
        if (screenY < prevY) {
          prevY = screenY;
          if (drawnY - screenY >= 1 || screenY <= 0) {
            let packed = colours[gi];
            if (sampleH < 0 && dist < 3600) { // sea sparkle in the sun lane
              const glint = hash2(Math.floor(x / 55), Math.floor(z / 55) + Math.floor(time * 1.6));
              if (glint > 0.976) packed = pack(255, 214, 150);
            }
            const fogStep = clamp(Math.floor(dist / 950), 0, 7);
            octx.fillStyle = fogColour(packed, fogStep);
            const top = Math.max(0, screenY);
            octx.fillRect(sx, top, 2, Math.min(H, drawnY) - top + 1);
            drawnY = screenY;
          }
          if (prevY <= 0) break;
        }
      }
      dist += Math.max(8, dist * 0.016);
    }
    yBuffer[sx] = prevY;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, 1280, 720);
}

// ---- projected scenery ---------------------------------------------------------
function poly(ctx, pts, fill) {
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
}
const P = (cam, x, y, z) => project(cam, x, y, z);

function drawRunway(ctx, cam, time) {
  const { x, z0, z1, halfW, elev } = RUNWAY;
  const corners = [
    P(cam, x - halfW, elev, z0), P(cam, x + halfW, elev, z0),
    P(cam, x + halfW, elev, z1), P(cam, x - halfW, elev, z1)];
  if (corners.some((c) => !c)) return;
  poly(ctx, corners, '#4b4a4c');
  // Threshold bars, centreline dashes and edge lights.
  ctx.strokeStyle = 'rgba(255,248,230,0.92)'; ctx.lineCap = 'round';
  for (let z = z0 + 60; z < z1 - 40; z += 90) {
    const a = P(cam, x, elev + 0.4, z), b = P(cam, x, elev + 0.4, z + 42);
    if (a && b) { ctx.lineWidth = Math.max(1, a.s * 2.2); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  for (const ze of [z0 + 26, z1 - 26]) {
    for (let i = -3; i <= 3; i++) {
      const a = P(cam, x + i * 6, elev + 0.4, ze - 16), b = P(cam, x + i * 6, elev + 0.4, ze + 16);
      if (a && b) { ctx.lineWidth = Math.max(1, a.s * 2.6); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
  }
  const blink = (Math.floor(time * 1.4) % 2 === 0);
  for (let z = z0; z <= z1; z += 100) {
    for (const side of [-1, 1]) {
      const p = P(cam, x + side * (halfW + 5), elev + 1.2, z);
      if (p && p.z < 3200) {
        ctx.fillStyle = blink ? '#ffd98a' : '#c98f3d';
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 1.1, 1, 4), 0, 7); ctx.fill();
      }
    }
  }
  // Hangar + windsock beside the strip.
  drawBox(ctx, cam, x + 95, elev, z1 - 190, 52, 30, 17, 0.2, '#b9c4c9', '#8a4a3a');
  drawBox(ctx, cam, x + 80, elev, z1 - 90, 26, 18, 12, 0.2, '#f3e2c2', '#a34a38');
  const poleBase = P(cam, x - 62, elev, z1 - 140), poleTop = P(cam, x - 62, elev + 13, z1 - 140);
  if (poleBase && poleTop) {
    ctx.strokeStyle = '#e8e2d4'; ctx.lineWidth = Math.max(1, poleTop.s * 0.7);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const sock = P(cam, x - 62 + 9, elev + 12.2, z1 - 140 + Math.sin(time * 2.2) * 2);
    if (sock) poly(ctx, [poleTop, sock, { x: poleTop.x, y: poleTop.y + poleTop.s * 2.4 }], '#e86a3a');
  }
}

function drawBox(ctx, cam, x, baseY, z, w, d, ht, rot, wall, roof) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const corner = (lx, lz, y) => P(cam, x + lx * c - lz * s, y, z + lx * s + lz * c);
  const g = [corner(-w / 2, -d / 2, baseY), corner(w / 2, -d / 2, baseY),
             corner(w / 2, d / 2, baseY), corner(-w / 2, d / 2, baseY)];
  const t = g.map((p, i) => corner([-w / 2, w / 2, w / 2, -w / 2][i], [-d / 2, -d / 2, d / 2, d / 2][i], baseY + ht));
  if ([...g, ...t].some((p) => !p)) return;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    poly(ctx, [g[i], g[j], t[j], t[i]], i % 2 ? shade(wall, 0.82) : wall);
  }
  const ridge = [corner(0, -d / 2 - 1, baseY + ht * 1.45), corner(0, d / 2 + 1, baseY + ht * 1.45)];
  if (ridge[0] && ridge[1]) {
    poly(ctx, [t[0], t[1], ridge[0]], roof);
    poly(ctx, [t[1], t[2], ridge[1], ridge[0]], shade(roof, 0.85));
    poly(ctx, [t[3], t[0], ridge[0], ridge[1]], shade(roof, 1.1));
    poly(ctx, [t[2], t[3], ridge[1]], roof);
  }
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) * f, 0, 255) | 0;
  const b = clamp((n & 255) * f, 0, 255) | 0;
  return `rgb(${r},${g},${b})`;
}

function drawLighthouse(ctx, cam, time) {
  const { x, z } = PLACES.lighthouse, base = heightAt(x, z);
  const bands = ['#f6efe0', '#c94f38', '#f6efe0', '#c94f38', '#f6efe0'];
  let y = base;
  for (let i = 0; i < bands.length; i++) {
    const w0 = 11 - i * 1.1, w1 = 11 - (i + 1) * 1.1, seg = 11;
    const a = P(cam, x - w0, y, z), b = P(cam, x + w0, y, z);
    const c = P(cam, x + w1, y + seg, z), d = P(cam, x - w1, y + seg, z);
    if (a && b && c && d) poly(ctx, [a, b, c, d], bands[i]);
    y += seg;
  }
  const lamp = P(cam, x, y + 5, z);
  if (lamp) {
    ctx.fillStyle = '#33404c';
    ctx.fillRect(lamp.x - lamp.s * 4.4, lamp.y - lamp.s * 4.6, lamp.s * 8.8, lamp.s * 6.4);
    const glow = 0.55 + 0.45 * Math.sin(time * 1.7);
    ctx.fillStyle = `rgba(255,224,150,${glow})`;
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y - lamp.s * 1.4, Math.max(2, lamp.s * 3.1), 0, 7); ctx.fill();
    // Rotating beam sweeping the dusk.
    const ba = time * 0.55;
    const tip = P(cam, x + Math.sin(ba) * 620, y - 26, z - Math.cos(ba) * 620);
    if (tip) {
      ctx.fillStyle = 'rgba(255,230,160,0.16)';
      ctx.beginPath(); ctx.moveTo(lamp.x, lamp.y - lamp.s * 1.4);
      ctx.lineTo(tip.x, tip.y - 26); ctx.lineTo(tip.x, tip.y + 26); ctx.closePath(); ctx.fill();
    }
  }
  drawBox(ctx, cam, x + 34, base, z + 18, 24, 16, 10, 0.4, '#f3e2c2', '#a34a38');
}

function drawBoat(ctx, cam, boat, time) {
  const bob = Math.sin(time * 1.3 + boat.x) * 0.8;
  const c = Math.cos(boat.rot), s = Math.sin(boat.rot);
  const at = (lx, ly, lz) => P(cam, boat.x + lx * c - lz * s, ly + bob, boat.z + lx * s + lz * c);
  const hull = [at(-26, 2, -6), at(16, 2, -7), at(30, 6, 0), at(16, 2, 7), at(-26, 2, 6)];
  if (hull.some((p) => !p)) return;
  poly(ctx, hull, boat.main ? '#b23c2e' : '#5d6e7a');
  const deck = [at(-24, 6.5, -5), at(15, 6.5, -6), at(27, 8, 0), at(15, 6.5, 6), at(-24, 6.5, 5)];
  if (!deck.some((p) => !p)) poly(ctx, deck, '#e8dcc4');
  const cab = [at(-16, 6, -4.5), at(-2, 6, -4.5), at(-2, 15, -4.5), at(-16, 15, -4.5)];
  if (!cab.some((p) => !p)) poly(ctx, cab, '#f6efe0');
  const mastB = at(8, 6, 0), mastT = at(8, 34, 0);
  if (mastB && mastT) {
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = Math.max(1, mastT.s);
    ctx.beginPath(); ctx.moveTo(mastB.x, mastB.y); ctx.lineTo(mastT.x, mastT.y); ctx.stroke();
    if (boat.main) { // orange rescue flag, flapping
      const flag = at(8 + 11 + Math.sin(time * 6) * 2, 31, 3);
      if (flag) poly(ctx, [mastT, flag, { x: mastT.x, y: mastT.y + mastT.s * 5 }], '#ff7a2e');
    }
  }
  // Wake V behind the hull.
  const w1 = at(-95, 0.6, -22), w2 = at(-30, 0.6, 0), w3 = at(-95, 0.6, 22);
  if (w1 && w2 && w3) {
    ctx.strokeStyle = 'rgba(255,240,220,0.4)'; ctx.lineWidth = Math.max(1, w2.s * 1.6);
    ctx.beginPath(); ctx.moveTo(w1.x, w1.y); ctx.lineTo(w2.x, w2.y); ctx.lineTo(w3.x, w3.y); ctx.stroke();
  }
}

export function drawScenery(ctx, cam, time) {
  // Clouds first (they are far and high).
  for (const cl of CLOUDS) {
    const x = cl.x + ((time * cl.drift) % 900);
    const p = P(cam, x, cl.y, cl.z);
    if (!p || p.z > 9000) continue;
    const w = cl.s * p.s;
    if (w < 14) continue;
    ctx.fillStyle = 'rgba(255,232,204,0.82)';
    for (const [ox, oy, r] of [[-0.34, 0.06, 0.20], [-0.16, -0.05, 0.26], [0.04, -0.11, 0.30], [0.24, -0.04, 0.24], [0.38, 0.06, 0.17], [-0.02, 0.05, 0.27]]) {
      ctx.beginPath();
      ctx.arc(p.x + ox * w, p.y + oy * w, r * w * 0.62, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,178,130,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.09, w * 0.46, w * 0.09, 0, 0, 7); ctx.fill();
  }

  drawRunway(ctx, cam, time);

  // Everything else painter-sorted far to near.
  const items = [];
  for (const t of TREES) {
    const d2 = (t.x - cam.x) ** 2 + (t.z - cam.z) ** 2;
    if (d2 < 2100 * 2100) items.push({ d2, kind: 'tree', o: t });
  }
  for (const h of HOUSES) items.push({ d2: (h.x - cam.x) ** 2 + (h.z - cam.z) ** 2, kind: 'house', o: h });
  for (const b of BOATS) items.push({ d2: (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2, kind: 'boat', o: b });
  items.push({ d2: (PLACES.lighthouse.x - cam.x) ** 2 + (PLACES.lighthouse.z - cam.z) ** 2, kind: 'light', o: null });
  items.sort((a, b) => b.d2 - a.d2);

  for (const it of items) {
    if (it.kind === 'tree') {
      const t = it.o;
      const base = P(cam, t.x, t.h, t.z), top = P(cam, t.x, t.h + t.s, t.z);
      if (!base || !top || top.s < 0.012) continue;
      const w = t.s * 0.34 * top.s;
      ctx.fillStyle = t.tone > 0.6 ? '#2f6b3e' : '#3c7a44';
      ctx.beginPath();
      ctx.moveTo(top.x, top.y); ctx.lineTo(base.x - w, base.y); ctx.lineTo(base.x + w, base.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,120,0.25)';
      ctx.beginPath();
      ctx.moveTo(top.x, top.y); ctx.lineTo(base.x - w, base.y); ctx.lineTo(base.x, base.y);
      ctx.closePath(); ctx.fill();
    } else if (it.kind === 'house') {
      const h = it.o;
      if (it.d2 < 4200 * 4200) drawBox(ctx, cam, h.x, h.h - 1, h.z, h.w, h.d, h.ht, h.rot, h.wall, h.roof);
    } else if (it.kind === 'boat') drawBoat(ctx, cam, it.o, time);
    else drawLighthouse(ctx, cam, time);
  }
}
