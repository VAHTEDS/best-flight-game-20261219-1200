// Title / briefing, pause, and the flight-log debrief screens. They are drawn
// over the live scene (the plane keeps flying its autopilot circuit behind
// the title), so the island is always on show.

import { panel, wrapText, fmtTime } from './hud.js';
import { MISSIONS } from './missions.js';

const INK = '#fff4dc', AMBER = '#ffb84d';

function dim(ctx, a) { ctx.fillStyle = `rgba(24,14,10,${a})`; ctx.fillRect(0, 0, 1280, 720); }

export function drawTitle(ctx, time) {
  dim(ctx, 0.22);
  panel(ctx, 250, 44, 780, 632, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER; ctx.font = '700 17px Georgia, serif';
  ctx.fillText('✈  EST. 1962 · PORT AMBER · ONE PLANE, ONE PILOT  ✈', 640, 96);
  ctx.fillStyle = INK; ctx.font = '700 64px Georgia, serif';
  ctx.fillText('Amber Coast Air', 640, 160);
  ctx.fillStyle = 'rgba(255,244,220,0.9)'; ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('The evening mail run: four jobs before the light goes.', 640, 192);

  ctx.textAlign = 'left';
  let y = 232;
  for (const m of MISSIONS) {
    ctx.fillStyle = AMBER; ctx.font = '700 19px Georgia, serif';
    ctx.fillText(m.title, 300, y);
    ctx.fillStyle = 'rgba(255,244,220,0.9)'; ctx.font = '15.5px Georgia, serif';
    const used = wrapText(ctx, m.brief, 300, y + 22, 680, 19, 2);
    y += 30 + used * 19 + 8;
  }

  ctx.fillStyle = AMBER; ctx.font = '700 16px Georgia, serif';
  ctx.fillText('CONTROLS', 300, y + 6);
  ctx.fillStyle = 'rgba(255,244,220,0.92)'; ctx.font = '15.5px Georgia, serif';
  const lines = [
    '↑ ↓ climb / descend      ← → or A D bank      Q E rudder',
    'W S or Shift Ctrl throttle      mouse wheel throttle      M mouse-steer',
    'SPACE drop cargo      G gear      F flaps      C cockpit      B brake',
    'P pause      R restart      N sound on/off',
  ];
  lines.forEach((l, i) => ctx.fillText(l, 300, y + 32 + i * 22));

  const pulse = 0.72 + Math.sin(time * 3) * 0.28;
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(255,184,77,${pulse})`;
  ctx.font = '700 27px Georgia, serif';
  ctx.fillText('Press ENTER or click to start the engine', 640, 650);
}

export function drawPause(ctx) {
  dim(ctx, 0.45);
  panel(ctx, 440, 210, 400, 300, 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK; ctx.font = '700 44px Georgia, serif';
  ctx.fillText('Paused', 640, 282);
  ctx.fillStyle = 'rgba(255,244,220,0.92)'; ctx.font = '18px Georgia, serif';
  const lines = ['P or Esc — resume', 'R — restart the evening', 'C — chase / cockpit view',
    'M — mouse steering', 'N — sound on / off'];
  lines.forEach((l, i) => ctx.fillText(l, 640, 332 + i * 32));
}

export function drawDebrief(ctx, state) {
  dim(ctx, 0.42);
  panel(ctx, 330, 64, 620, 592, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER; ctx.font = '700 15px Georgia, serif';
  ctx.fillText('AMBER COAST AIR · FLIGHT LOG', 640, 104);
  ctx.fillStyle = INK; ctx.font = '700 42px Georgia, serif';
  ctx.fillText(state.debriefTitle || 'Debrief', 640, 152);
  ctx.fillStyle = 'rgba(255,244,220,0.92)'; ctx.font = 'italic 17px Georgia, serif';
  ctx.textAlign = 'left';
  wrapText(ctx, state.debriefNote || '', 400, 184, 480, 22, 2);

  ctx.textAlign = 'left';
  let y = 248;
  for (const entry of state.log) {
    ctx.fillStyle = entry.ok ? '#a8e6a1' : '#ff9d7a';
    ctx.font = '700 19px Georgia, serif';
    ctx.fillText(entry.ok ? '✓' : '✗', 392, y);
    ctx.fillStyle = INK; ctx.font = '18px Georgia, serif';
    ctx.fillText(entry.label, 424, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = AMBER; ctx.font = '700 18px Georgia, serif';
    ctx.fillText(entry.points ? `+${entry.points}` : '—', 888, y);
    ctx.textAlign = 'left';
    if (entry.detail) {
      ctx.fillStyle = 'rgba(255,244,220,0.72)'; ctx.font = '14.5px Georgia, serif';
      ctx.fillText(entry.detail, 424, y + 20);
      y += 22;
    }
    y += 36;
  }

  ctx.strokeStyle = 'rgba(255,205,140,0.45)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(392, y + 2); ctx.lineTo(888, y + 2); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = '700 23px Georgia, serif';
  ctx.fillText(`Score ${state.score}`, 392, y + 40);
  ctx.textAlign = 'right';
  ctx.fillText(`Time ${fmtTime(state.time)} · Fuel ${Math.round(state.plane.fuel)}%`, 888, y + 40);

  const pulse = 0.72 + Math.sin(performance.now() / 330) * 0.28;
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(255,184,77,${pulse})`;
  ctx.font = '700 23px Georgia, serif';
  ctx.fillText('Press ENTER or click to fly the evening again', 640, 622);
}

export function drawCrashBanner(ctx, state) {
  dim(ctx, 0.3);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a6a'; ctx.font = '700 58px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 14;
  ctx.fillText(state.crashTitle || 'Down!', 640, 300);
  ctx.shadowBlur = 0;
  ctx.fillStyle = INK; ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText(state.crashNote || '', 640, 342);
}
