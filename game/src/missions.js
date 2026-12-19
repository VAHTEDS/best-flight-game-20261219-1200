// The evening's work for Amber Coast Air, in order:
//   1. Ring run      — thread six glowing rings around the coast, in order.
//   2. Cargo drop    — drop a supply crate (Space) onto Kestrel Meadow.
//   3. Rescue spot   — find the FV Marigold east of Port Amber, circle her low.
//   4. Home landing  — bring her back and land on Amber Field, heading north.
// Fuel burns the whole time; the debrief scores rings, drop accuracy, the
// rescue, the landing, remaining fuel and the clock.

import { project, clamp } from './camera.js';
import { PLACES, RUNWAY, heightAt } from './terrain.js';

export const RINGS = [
  { x: -950, y: 300, z: -300, r: 42, label: 'over the north shore' },
  { x: -120, y: 360, z: -1020, r: 42, label: 'above the pine hills' },
  { x: 820, y: 330, z: -1420, r: 42, label: 'along the north coast' },
  { x: 1780, y: 290, z: -760, r: 42, label: 'toward Gull Rock Light' },
  { x: 2220, y: 250, z: 180, r: 42, label: 'down the east coast' },
  { x: 1520, y: 280, z: 900, r: 42, label: 'over Port Amber rooftops' },
];

export const MISSIONS = [
  { id: 'rings', title: '1 · The Ring Run',
    brief: 'Thread all six rings in order. The next ring burns amber; the rest wait pale.' },
  { id: 'cargo', title: '2 · Cargo for Kestrel Meadow',
    brief: 'Line up over the meadow target and press SPACE to drop the crate. Wind drifts it east — aim west of the mark.' },
  { id: 'rescue', title: '3 · Spot the Marigold',
    brief: 'The fishing boat FV Marigold is overdue east of Port Amber. Find her orange flag, then circle within 270 m, below 170 m, for 4 seconds.' },
  { id: 'land', title: '4 · Bring Her Home',
    brief: 'Land on Amber Field heading north: gear down (G), flaps (F), gentle sink, on the centreline. Then brake to a stop.' },
];

export function objectivePoint(state) {
  const m = MISSIONS[state.mission];
  if (!m) return null;
  if (m.id === 'rings') { const r = RINGS[state.ring]; return r ? { ...r, name: `Ring ${state.ring + 1} of 6` } : null; }
  if (m.id === 'cargo') return { x: PLACES.meadow.x, y: heightAt(PLACES.meadow.x, PLACES.meadow.z) + 6, z: PLACES.meadow.z, name: 'Kestrel Meadow' };
  if (m.id === 'rescue') return { x: PLACES.boat.x, y: 14, z: PLACES.boat.z, name: 'FV Marigold (search area)' };
  return { x: RUNWAY.x, y: RUNWAY.elev + 8, z: 1280, name: 'Amber Field runway' };
}

// A ring as a circle of glowing segments standing across the flight path.
export function drawRing(ctx, cam, ring, active, time, done) {
  if (done) return;
  const segs = 36;
  const pulse = active ? 1 + Math.sin(time * 3.2) * 0.035 : 1;
  // Ring plane faces the previous ring (or the airfield for ring 1).
  const idx = RINGS.indexOf(ring);
  const from = idx > 0 ? RINGS[idx - 1] : { x: RUNWAY.x, z: 900 };
  let nx = ring.x - from.x, nz = ring.z - from.z;
  const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
  const rx = -nz, rz = nx; // horizontal radius direction
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const rr = ring.r * pulse;
    const p = project(cam,
      ring.x + rx * Math.cos(a) * rr,
      ring.y + Math.sin(a) * rr,
      ring.z + rz * Math.cos(a) * rr);
    pts.push(p);
  }
  if (pts.some((p) => !p)) return;
  const centre = project(cam, ring.x, ring.y, ring.z);
  if (active && centre) {
    const halo = ctx.createRadialGradient(centre.x, centre.y, 4, centre.x, centre.y, ring.r * centre.s * 1.5);
    halo.addColorStop(0, 'rgba(255,190,80,0.20)');
    halo.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(centre.x, centre.y, ring.r * centre.s * 1.5, 0, 7); ctx.fill();
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < segs; i++) {
    ctx.strokeStyle = active
      ? (i % 2 ? '#ffb84d' : '#ffe3a3')
      : 'rgba(220,235,240,0.55)';
    ctx.lineWidth = clamp((pts[i].s * 3.4), 1.2, 13);
    ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[i + 1].x, pts[i + 1].y); ctx.stroke();
  }
  if (active && centre && centre.z < 2600) {
    ctx.fillStyle = '#fff2cf';
    ctx.font = `700 ${clamp(centre.s * 17, 11, 30)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText(String(idx + 1), centre.x, centre.y - ring.r * centre.s - 10);
  }
}

// Concentric target rings painted on the meadow + a smoke column to find it by.
export function drawCargoTarget(ctx, cam, time) {
  const { x, z } = PLACES.meadow, y = heightAt(x, z) + 1.2;
  for (const [r, col] of [[46, '#e86a3a'], [32, '#f6efe0'], [18, '#e86a3a'], [7, '#ffd98a']]) {
    const pts = [];
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      pts.push(project(cam, x + Math.cos(a) * r, y, z + Math.sin(a) * r));
    }
    if (pts.some((p) => !p)) continue;
    ctx.fillStyle = col; ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 7; i++) {
    const t = ((time * 0.16 + i / 7) % 1);
    const p = project(cam, x + 52 + t * 46, y + 6 + t * 95, z + 20);
    if (!p) continue;
    ctx.fillStyle = `rgba(255,140,70,${0.5 * (1 - t)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * (5 + t * 13), 2, 42), 0, 7); ctx.fill();
  }
}

// The falling crate under its little parachute.
export function drawCrate(ctx, cam, crate) {
  if (!crate || crate.landed) return;
  const p = project(cam, crate.x, crate.y, crate.z);
  if (!p) return;
  const s = clamp(p.s, 0.05, 3);
  ctx.fillStyle = '#e86a3a';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 16 * s, 17 * s, Math.PI, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6efe0';
  ctx.beginPath(); ctx.arc(p.x, p.y - 16 * s, 17 * s, Math.PI * 1.32, Math.PI * 1.68);
  ctx.lineTo(p.x, p.y - 16 * s); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,25,0.8)'; ctx.lineWidth = Math.max(1, s);
  for (const dx of [-15, 15]) {
    ctx.beginPath(); ctx.moveTo(p.x + dx * s, p.y - 16 * s); ctx.lineTo(p.x, p.y - 2 * s); ctx.stroke();
  }
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(p.x - 7 * s, p.y - 2 * s, 14 * s, 12 * s);
  ctx.strokeStyle = '#5d4023'; ctx.strokeRect(p.x - 7 * s, p.y - 2 * s, 14 * s, 12 * s);
}

// Rescue search area: a faint dashed circle on the sea (the boat is inside it).
export function drawSearchArea(ctx, cam, time) {
  const { x, z } = PLACES.boat;
  ctx.strokeStyle = 'rgba(255,220,160,0.5)';
  ctx.setLineDash([10, 9]); ctx.lineDashOffset = -time * 22;
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const p = project(cam, x + Math.cos(a) * 430, 2, z + Math.sin(a) * 430);
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
}
