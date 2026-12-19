// Instruments, always lit: compass tape across the top, airspeed and altitude
// tapes at the sides, artificial horizon, throttle / fuel / damage bars, a
// minimap of the island, the mission card, and the objective marker that
// points at whatever you are flying for next.

import { clamp, headingDeg, compassName, bearingOf, angleWrap } from './camera.js';
import { PLACES, RUNWAY } from './terrain.js';
import { MISSIONS } from './missions.js';

const INK = '#fff4dc', AMBER = '#ffb84d', PANEL = 'rgba(28,20,16,0.62)';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
}
export { panel };

function compassTape(ctx, heading) {
  const deg = headingDeg(heading);
  panel(ctx, 440, 14, 400, 52);
  ctx.save();
  ctx.beginPath(); ctx.rect(448, 14, 384, 52); ctx.clip();
  ctx.textAlign = 'center';
  for (let raw = Math.floor((deg - 62) / 5) * 5; raw <= deg + 62; raw += 5) {
    const v = ((raw % 360) + 360) % 360;
    const x = 640 + (raw - deg) * 3.1;
    if (v % 45 === 0) {
      ctx.fillStyle = v === 0 ? AMBER : INK;
      ctx.font = '700 21px Georgia, serif';
      ctx.fillText(compassName(v), x, 44);
    } else if (v % 30 === 0) {
      ctx.fillStyle = 'rgba(255,244,220,0.85)';
      ctx.font = '600 13px Georgia, serif';
      ctx.fillText(String(v / 10).padStart(2, '0'), x, 42);
    }
    ctx.fillStyle = 'rgba(255,244,220,0.6)';
    ctx.fillRect(x - 0.8, 50, 1.6, v % 15 === 0 ? 10 : 6);
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.moveTo(640, 66); ctx.lineTo(631, 54); ctx.lineTo(649, 54); ctx.closePath(); ctx.fill();
  ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(`${String(deg).padStart(3, '0')}° ${compassName(deg)}`, 640, 88);
}

function tape(ctx, x, label, value, unit, step, fmt, warn) {
  panel(ctx, x, 250, 96, 220);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, 258, 96, 204); ctx.clip();
  ctx.textAlign = 'center';
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const y = 360 - (v - value) / step * 46;
    ctx.fillStyle = 'rgba(255,244,220,0.75)';
    ctx.font = '600 16px Georgia, serif';
    ctx.fillText(fmt(v), x + 48, y + 5);
    ctx.fillRect(x + 8, y - 1, 12, 2); ctx.fillRect(x + 76, y - 1, 12, 2);
  }
  ctx.restore();
  ctx.fillStyle = warn ? '#ff6a4d' : '#2c1e14';
  ctx.beginPath(); ctx.roundRect(x + 10, 338, 76, 44, 8); ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = warn ? '#fff' : INK;
  ctx.font = '700 25px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(fmt(Math.round(value)), x + 48, 369);
  ctx.fillStyle = AMBER; ctx.font = '700 12px Georgia, serif';
  ctx.fillText(label, x + 48, 240);
  ctx.fillStyle = 'rgba(255,244,220,0.8)'; ctx.font = '600 11px Georgia, serif';
  ctx.fillText(unit, x + 48, 492);
}

function horizon(ctx, plane) {
  const x = 118, y = 606, r = 58;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-plane.roll);
  const off = clamp(plane.pitch, -0.7, 0.7) * 74;
  ctx.fillStyle = '#6fa8c9'; ctx.fillRect(-r - 8, -r - 8 + off, (r + 8) * 2, r + 8);
  ctx.fillStyle = '#8a6238'; ctx.fillRect(-r - 8, off, (r + 8) * 2, r + 8);
  ctx.fillStyle = '#fff4dc'; ctx.fillRect(-r - 8, off - 1.4, (r + 8) * 2, 2.8);
  for (const p of [-20, -10, 10, 20]) {
    ctx.fillRect(-16, off - p * 2.1, 32, 2);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,205,140,0.7)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 30, y); ctx.lineTo(x - 10, y); ctx.lineTo(x, y + 7);
  ctx.lineTo(x + 10, y); ctx.lineTo(x + 30, y); ctx.stroke();
  ctx.fillStyle = AMBER; ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r + 16);
}

function bar(ctx, x, y, w, label, frac, colour, text) {
  ctx.fillStyle = AMBER; ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = 'rgba(20,14,10,0.72)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x + 1.5, y + 1.5, (w - 3) * clamp(frac, 0, 1), 10, 5); ctx.fill(); }
  ctx.fillStyle = INK; ctx.font = '600 11px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText(text, x + w, y - 4);
}

function minimap(ctx, plane, objective) {
  const x = 1052, y = 486, w = 208, h = 208;
  panel(ctx, x, y, w, h, 14);
  const mx = (wx) => x + w / 2 + wx / 5600 * (w / 2 - 8);
  const mz = (wz) => y + h / 2 + wz / 5000 * (h / 2 - 8);
  // Island blob.
  ctx.fillStyle = '#7d9c5a';
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, 60, 50, -0.18, 0, 7); ctx.fill();
  ctx.fillStyle = '#a8b878';
  ctx.beginPath(); ctx.ellipse(x + w / 2 - 14, y + h / 2 - 11, 36, 27, -0.3, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8d9a8';
  ctx.beginPath(); ctx.ellipse(mx(PLACES.peak.x), mz(PLACES.peak.z), 13, 10, 0, 0, 7); ctx.fill();
  // Runway + places.
  ctx.strokeStyle = '#fff4dc'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(mx(RUNWAY.x), mz(RUNWAY.z0)); ctx.lineTo(mx(RUNWAY.x), mz(RUNWAY.z1)); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = '600 10px Georgia, serif'; ctx.textAlign = 'left';
  for (const p of [PLACES.village, PLACES.lighthouse, PLACES.meadow]) {
    ctx.beginPath(); ctx.arc(mx(p.x), mz(p.z), 3, 0, 7); ctx.fill();
  }
  ctx.fillText('Port Amber', mx(PLACES.village.x) - 8, mz(PLACES.village.z) + 16);
  ctx.fillText('Amber Field', mx(RUNWAY.x) - 62, mz(950) + 4);
  ctx.fillStyle = AMBER; ctx.font = '700 11px Georgia, serif';
  ctx.fillText('N ↑', x + w - 34, y + 18);
  if (objective) {
    const pulse = 5 + Math.sin(performance.now() / 220) * 1.6;
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(mx(objective.x), mz(objective.z), pulse + 4, 0, 7); ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(mx(objective.x), mz(objective.z), 3.4, 0, 7); ctx.fill();
  }
  // Plane arrow.
  ctx.save();
  ctx.translate(mx(plane.x), mz(plane.z)); ctx.rotate(plane.heading);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#b23c2e'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}

export function drawHud(ctx, state, objective) {
  const plane = state.plane;
  compassTape(ctx, plane.heading);
  const knots = plane.speed * 1.944;
  tape(ctx, 18, 'AIRSPEED · KT', knots, '', 20, (v) => String(v), knots < 58 && !plane.onGround);
  tape(ctx, 1166, 'ALTITUDE · FT', plane.y * 3.281, '', 200, (v) => String(v), false);
  horizon(ctx, plane);

  // Throttle / fuel / damage cluster, bottom centre-left.
  panel(ctx, 196, 566, 252, 128);
  bar(ctx, 214, 596, 216, 'THROTTLE', plane.throttle, '#ffb84d', `${Math.round(plane.throttle * 100)}%`);
  bar(ctx, 214, 634, 216, 'FUEL', plane.fuel / 100, plane.fuel < 18 ? '#ff6a4d' : '#a8e6a1', `${Math.round(plane.fuel)}%`);
  bar(ctx, 214, 672, 216, 'AIRFRAME', 1 - plane.damage / 100, plane.damage > 55 ? '#ff6a4d' : '#9fd8ff',
    plane.damage < 1 ? 'sound' : `${Math.round(plane.damage)}% dmg`);
  ctx.fillStyle = INK; ctx.font = '600 12px Georgia, serif'; ctx.textAlign = 'left';
  ctx.font = '600 11.5px Georgia, serif';
  ctx.fillText(`GEAR ${plane.gear > 0.9 ? 'DOWN' : plane.gear < 0.1 ? 'UP' : '···'}`, 214, 560);
  ctx.fillText(`FLAPS ${plane.flaps ? 'DOWN' : 'UP'}`, 300, 560);
  const vs = Math.round(plane.vspeed * 196.85);
  ctx.fillText(`V/S ${vs >= 0 ? '+' : ''}${vs}`, 388, 560);

  minimap(ctx, plane, objective);

  // Mission card, top-left.
  const m = MISSIONS[state.mission];
  panel(ctx, 18, 14, 372, m ? 118 : 74);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER; ctx.font = '700 13px Georgia, serif';
  ctx.fillText('AMBER COAST AIR · EVENING MAIL RUN', 34, 38);
  ctx.fillStyle = INK; ctx.font = '700 21px Georgia, serif';
  ctx.fillText(m ? m.title : 'All missions complete', 34, 66);
  if (m) {
    ctx.fillStyle = 'rgba(255,244,220,0.88)'; ctx.font = '15px Georgia, serif';
    wrapText(ctx, state.objectiveText || m.brief, 34, 90, 342, 19, 2);
  }
  // Score + clock, top-right.
  panel(ctx, 892, 14, 370, 74);
  ctx.textAlign = 'right';
  ctx.fillStyle = AMBER; ctx.font = '700 13px Georgia, serif';
  ctx.fillText('SCORE', 1246, 38);
  ctx.fillStyle = INK; ctx.font = '700 30px Georgia, serif';
  ctx.fillText(String(state.score), 1246, 72);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER; ctx.font = '700 13px Georgia, serif';
  ctx.fillText('FLIGHT TIME', 908, 38);
  ctx.fillStyle = INK; ctx.font = '700 26px Georgia, serif';
  ctx.fillText(fmtTime(state.time), 908, 72);

  // Warnings + transient message.
  const warn = state.warning;
  if (warn) {
    const blink = Math.floor(performance.now() / 360) % 2 === 0;
    ctx.fillStyle = blink ? 'rgba(178,44,32,0.88)' : 'rgba(120,30,22,0.88)';
    ctx.beginPath(); ctx.roundRect(490, 104, 300, 42, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 22px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(warn, 640, 133);
  }
  if (state.message && performance.now() / 1000 < state.messageUntil) {
    panel(ctx, 365, 148, 550, 48);
    ctx.fillStyle = INK; ctx.font = '600 19px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(state.message, 640, 179);
  }
  // Radio line from the tower.
  if (state.radio && performance.now() / 1000 < state.radioUntil) {
    ctx.fillStyle = 'rgba(255,244,220,0.92)';
    ctx.font = 'italic 600 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 6;
    ctx.fillText(`“${state.radio}”`, 640, 606);
    ctx.shadowBlur = 0;
  }
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function wrapText(ctx, text, x, y, maxW, lineH, maxLines = 6) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      line = ''; lines++;
      if (lines >= maxLines) return lines;
    }
    line += w + ' ';
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
  return lines + 1;
}

// Off-screen objective arrow + distance, pinned to the screen edge.
export function drawObjectiveMarker(ctx, cam, plane, objective, projectFn) {
  if (!objective) return;
  const dist = Math.hypot(objective.x - plane.x, objective.y - plane.y, objective.z - plane.z);
  const p = projectFn(cam, objective.x, objective.y, objective.z);
  let x, y, onScreen = false;
  if (p && p.x > 70 && p.x < 1210 && p.y > 90 && p.y < 640) { x = p.x; y = p.y; onScreen = true; }
  else {
    const rel = angleWrap(bearingOf(objective.x - plane.x, objective.z - plane.z) - plane.heading);
    x = clamp(640 + Math.sin(rel) * 520, 90, 1190);
    y = Math.abs(rel) > 2.4 ? 600 : clamp(340 - (objective.y - plane.y) * 0.35, 120, 580);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(clamp(rel, -1.5, 1.5));
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(12, 8); ctx.lineTo(-12, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    y += 30;
  }
  ctx.fillStyle = 'rgba(28,20,16,0.66)';
  const label = `${objective.name} · ${dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m'}`;
  ctx.font = '700 15px Georgia, serif';
  const w = ctx.measureText(label).width + 22;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - (onScreen ? 52 : 14), w, 26, 8); ctx.fill();
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.fillText(label, x, y - (onScreen ? 34 : -4));
  if (onScreen) {
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(x, y, 15 + Math.sin(performance.now() / 240) * 3, 0, 7); ctx.stroke();
  }
}
