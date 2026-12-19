// The aircraft: "ACA-7", a cream-and-crimson high-wing prop plane drawn as
// vector shapes from a chase view (banking, spinning prop, gear, flaps, nav
// lights, exhaust puffs), plus a cockpit view with dashboard and yoke.

import { project, clamp } from './camera.js';
import { heightAt } from './terrain.js';

// Soft shadow blob on the ground beneath the plane — sells height at a glance.
export function drawPlaneShadow(ctx, cam, plane) {
  const gy = Math.max(heightAt(plane.x, plane.z), 0);
  const p = project(cam, plane.x + 14, gy + 1, plane.z + 8);
  if (!p || plane.y - gy > 520) return;
  const fade = clamp(1 - (plane.y - gy) / 520, 0, 1) * 0.34;
  ctx.fillStyle = `rgba(30,26,40,${fade})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, clamp(p.s * 15, 3, 90), clamp(p.s * 4.6, 1.5, 26), 0, 0, 7);
  ctx.fill();
}

export function drawPlane(ctx, plane, time, opts = {}) {
  const cx = 640 + (opts.swayX || 0);
  const cy = 486 + (opts.swayY || 0) - clamp(plane.pitch, -0.5, 0.5) * 46;
  const scale = opts.scale || 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(clamp(plane.roll, -1.25, 1.25) * 0.82);
  ctx.scale(scale, scale * (1 - Math.abs(clamp(plane.pitch, -0.6, 0.6)) * 0.16));

  const cream = '#f7ecd4', crimson = '#b23c2e', dark = '#33404c', shade = '#e3d3ae';

  // Tailplane + fin (nearest the camera, drawn first).
  ctx.fillStyle = crimson;
  ctx.beginPath();
  ctx.moveTo(-88, 62); ctx.lineTo(-14, 44); ctx.lineTo(14, 44); ctx.lineTo(88, 62);
  ctx.lineTo(78, 76); ctx.lineTo(-78, 76); ctx.closePath(); ctx.fill();
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(-7, 58); ctx.lineTo(0, 6); ctx.lineTo(10, 8); ctx.lineTo(12, 58);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = crimson;
  ctx.beginPath();
  ctx.moveTo(-2, 30); ctx.lineTo(3, 10); ctx.lineTo(10, 11); ctx.lineTo(11, 30);
  ctx.closePath(); ctx.fill();

  // Main wing with dihedral, crimson tips, aileron shading.
  const flap = plane.flaps ? 9 : 0;
  for (const side of [-1, 1]) {
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.moveTo(side * 16, -26);
    ctx.lineTo(side * 196, -58);
    ctx.lineTo(side * 208, -44);
    ctx.lineTo(side * 30, 2 + flap * 0.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = crimson;
    ctx.beginPath();
    ctx.moveTo(side * 168, -52); ctx.lineTo(side * 196, -58);
    ctx.lineTo(side * 208, -44); ctx.lineTo(side * 178, -36);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(120,90,50,0.35)';
    ctx.beginPath();
    ctx.moveTo(side * 34, -4 + flap * 0.4); ctx.lineTo(side * 170, -38);
    ctx.lineTo(side * 172, -31); ctx.lineTo(side * 40, 3 + flap);
    ctx.closePath(); ctx.fill();
    // Strut from fuselage to wing.
    ctx.strokeStyle = dark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(side * 15, 26); ctx.lineTo(side * 92, -34); ctx.stroke();
  }

  // Fuselage: tapered body running away from the camera to the nose.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, shade); body.addColorStop(0.42, cream);
  body.addColorStop(0.72, '#fff8e6'); body.addColorStop(1, shade);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, 66);
  ctx.bezierCurveTo(-30, 30, -31, -16, -19, -58);
  ctx.bezierCurveTo(-13, -82, -7, -94, 0, -96);
  ctx.bezierCurveTo(7, -94, 13, -82, 19, -58);
  ctx.bezierCurveTo(31, -16, 30, 30, 13, 66);
  ctx.bezierCurveTo(5, 74, -5, 74, -13, 66);
  ctx.closePath(); ctx.fill();
  // Crimson cheatline + registration.
  ctx.fillStyle = crimson;
  ctx.beginPath();
  ctx.moveTo(-24, 18); ctx.quadraticCurveTo(0, 26, 24, 18);
  ctx.lineTo(23, 30); ctx.quadraticCurveTo(0, 38, -23, 30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark;
  ctx.font = '700 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('ACA-7', 0, 56);

  // Cabin glass with a sunset glint.
  const glass = ctx.createLinearGradient(-16, -66, 16, -26);
  glass.addColorStop(0, '#2c4a63'); glass.addColorStop(0.55, '#7fb0cf'); glass.addColorStop(1, '#f2b879');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-16, -24);
  ctx.bezierCurveTo(-17, -52, -9, -66, 0, -67);
  ctx.bezierCurveTo(9, -66, 17, -52, 16, -24);
  ctx.quadraticCurveTo(0, -17, -16, -24);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(51,64,76,0.85)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -67); ctx.lineTo(0, -20); ctx.stroke();

  // Landing gear: legs + spats + wheels when down.
  if (plane.gear > 0.05) {
    const g = plane.gear;
    for (const side of [-1, 1]) {
      ctx.strokeStyle = dark; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(side * 17, 24); ctx.lineTo(side * (30 + 12 * g), 24 + 44 * g);
      ctx.stroke();
      ctx.fillStyle = crimson;
      ctx.beginPath();
      ctx.ellipse(side * (32 + 12 * g), 30 + 46 * g, 9, 15 * g + 3, side * 0.18, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#22262b';
      ctx.beginPath();
      ctx.ellipse(side * (32 + 12 * g), 40 + 46 * g, 7.5, 9.5, 0, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = dark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, -52 + 30 * g); ctx.stroke();
    ctx.fillStyle = '#22262b';
    ctx.beginPath(); ctx.ellipse(0, -48 + 34 * g, 5.5, 7.5, 0, 0, 7); ctx.fill();
  }

  // Propeller: translucent disc + two blurred blades at the nose.
  const propR = 56;
  ctx.fillStyle = 'rgba(240,230,210,0.13)';
  ctx.beginPath(); ctx.ellipse(0, -98, propR, propR * 0.94, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(240,230,210,0.30)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, -98, propR, propR * 0.94, 0, 0, 7); ctx.stroke();
  if (plane.engineOn) {
    const a = time * (14 + plane.throttle * 46);
    for (const off of [0, Math.PI]) {
      ctx.save(); ctx.translate(0, -98); ctx.rotate(a + off);
      ctx.fillStyle = 'rgba(58,44,32,0.72)';
      ctx.beginPath();
      ctx.moveTo(-4.5, 0); ctx.lineTo(-2.5, -propR); ctx.lineTo(3.5, -propR);
      ctx.lineTo(4.5, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  } else {
    ctx.save(); ctx.translate(0, -98); ctx.rotate(0.6);
    ctx.fillStyle = '#3a2c20';
    ctx.fillRect(-4, -propR, 8, propR * 2);
    ctx.restore();
  }
  ctx.fillStyle = crimson;
  ctx.beginPath(); ctx.ellipse(0, -98, 8, 10, 0, 0, 7); ctx.fill();

  // Nav lights: port red, starboard green, tail strobe.
  const strobe = (time % 1.1) < 0.07;
  ctx.fillStyle = '#ff4a3a';
  ctx.beginPath(); ctx.arc(-204, -50, 4.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#3aff7a';
  ctx.beginPath(); ctx.arc(204, -50, 4.6, 0, 7); ctx.fill();
  if (strobe) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(0, 70, 5, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// Cockpit: glareshield, simple lit gauges, yoke that moves with the controls.
export function drawCockpit(ctx, plane, time, input) {
  // Prop arc ahead.
  if (plane.engineOn) {
    ctx.strokeStyle = 'rgba(50,38,28,0.35)'; ctx.lineWidth = 7;
    const a = time * (16 + plane.throttle * 40);
    for (const off of [0, Math.PI]) {
      ctx.beginPath();
      ctx.moveTo(640, 330);
      ctx.lineTo(640 + Math.cos(a + off) * 215, 330 + Math.sin(a + off) * 215);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(240,230,210,0.10)';
    ctx.beginPath(); ctx.arc(640, 330, 218, 0, 7); ctx.fill();
  }
  // Window pillars.
  ctx.fillStyle = '#2c2620';
  ctx.beginPath(); ctx.moveTo(0, 720); ctx.lineTo(0, 210); ctx.lineTo(120, 720); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(1280, 720); ctx.lineTo(1280, 210); ctx.lineTo(1160, 720); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, 1280, 34);
  // Dashboard.
  const dash = ctx.createLinearGradient(0, 520, 0, 720);
  dash.addColorStop(0, '#4a3a2c'); dash.addColorStop(0.16, '#33291f'); dash.addColorStop(1, '#211a14');
  ctx.fillStyle = dash;
  ctx.beginPath();
  ctx.moveTo(70, 720); ctx.lineTo(120, 548);
  ctx.quadraticCurveTo(640, 500, 1160, 548);
  ctx.lineTo(1210, 720); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.35)'; ctx.lineWidth = 2; ctx.stroke();

  const gauge = (x, y, r, label, frac, colour) => {
    ctx.fillStyle = '#141a20';
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.4; ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
      ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
      ctx.stroke();
    }
    const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = colour; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); ctx.stroke();
    ctx.fillStyle = '#e8dcc4'; ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r * 0.62);
  };
  gauge(430, 626, 52, 'KNOTS', plane.speed * 1.94 / 160, '#ffd98a');
  gauge(640, 612, 58, 'ALT ×100 FT', (plane.y * 3.28 % 1000) / 1000, '#9fd8ff');
  gauge(850, 626, 52, 'RPM', plane.engineOn ? 0.22 + plane.throttle * 0.72 : 0, '#ff9d7a');
  gauge(300, 646, 36, 'FUEL', plane.fuel / 100, '#a8e6a1');
  gauge(980, 646, 36, 'V/S', clamp(0.5 + plane.vspeed / 24, 0, 1), '#e8dcc4');

  // Yoke.
  const yx = 640 + input.roll * 26, yy = 700 + input.pitch * 16;
  ctx.save(); ctx.translate(yx, yy); ctx.rotate(input.roll * 0.5);
  ctx.strokeStyle = '#191410'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-72, -18); ctx.quadraticCurveTo(0, 16, 72, -18); ctx.stroke();
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, 44); ctx.stroke();
  ctx.restore();
  // Throttle quadrant.
  ctx.fillStyle = '#191410'; ctx.fillRect(1086, 596, 26, 104);
  ctx.fillStyle = '#c94f38';
  ctx.beginPath(); ctx.arc(1099, 690 - plane.throttle * 84, 13, 0, 7); ctx.fill();
}
