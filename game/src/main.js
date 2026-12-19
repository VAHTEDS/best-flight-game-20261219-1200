// Amber Coast Air — main loop, flight model, mission logic and rendering.
// A golden-hour mail run over a procedural island: thread the ring course,
// drop cargo on Kestrel Meadow, spot the overdue FV Marigold, then land
// back at Amber Field before the fuel (or the light) runs out.

import { makeCamera, project, clamp, angleWrap, bearingOf } from './camera.js';
import { buildWorld, drawSky, drawTerrain, drawScenery, heightAt, onRunway, PLACES, RUNWAY } from './terrain.js';
import { RINGS, MISSIONS, objectivePoint, drawRing, drawCargoTarget, drawCrate, drawSearchArea } from './missions.js';
import { drawPlane, drawPlaneShadow, drawCockpit } from './plane.js';
import { drawHud, drawObjectiveMarker } from './hud.js';
import { drawTitle, drawPause, drawDebrief, drawCrashBanner } from './screens.js';
import { initInput, held, drainPressed, mouse } from './input.js';
import { initAudio, updateEngine, setMuted, isMuted, sfx } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
buildWorld();

const freshPlane = () => ({
  x: RUNWAY.x, y: RUNWAY.elev + 2.4, z: RUNWAY.z1 - 130, heading: 0,
  pitch: 0, roll: 0, speed: 0, throttle: 0, fuel: 100, damage: 0,
  gear: 1, gearTarget: 1, flaps: false, engineOn: true, onGround: true, vspeed: 0,
});

const state = {
  mode: 'title', plane: freshPlane(), mission: 0, ring: 0, score: 0, time: 0,
  log: [], crate: null, rescueTimer: 0, cockpit: false, shot: null,
  message: '', messageUntil: 0, radio: '', radioUntil: 0, warning: '',
  objectiveText: '', debriefTitle: '', debriefNote: '', crashTitle: '', crashNote: '',
  crashTimer: 0, serviced: false, ringPoints: 0, bestRing: 99, stallWarnAt: 0,
};
const puffs = [];
let titleAngle = 2.4, shake = 0, lastWarnSfx = 0;

const now = () => performance.now() / 1000;
function say(text, secs = 4) { state.message = text; state.messageUntil = now() + secs; }
function radio(text, secs = 6) { state.radio = text; state.radioUntil = now() + secs; sfx.radio(); }

function startFlight() {
  state.plane = freshPlane();
  Object.assign(state, {
    mode: 'play', mission: 0, ring: 0, score: 0, time: 0, log: [], crate: null,
    rescueTimer: 0, warning: '', serviced: false, ringPoints: 0, bestRing: 99,
    objectiveText: 'Throttle up with W, rotate at 55 knots (↑), climb north to ring 1.',
  });
  say('Engine running. W for throttle — rotate at 55 knots with ↑', 6);
  radio('Amber Tower: ACA-7, cleared for take-off, heading north. Good hunting.');
  sfx.click();
}

function completeMission(entry, nextObjective) {
  state.log.push(entry);
  state.score += entry.points;
  state.mission++;
  state.objectiveText = nextObjective || '';
  if (MISSIONS[state.mission]) radio(`Amber Tower: ${MISSIONS[state.mission].title} — ${MISSIONS[state.mission].brief}`, 7);
}

function finishFlight(title, note, bonus) {
  if (bonus) { state.log.push(bonus); state.score += bonus.points; }
  state.debriefTitle = title; state.debriefNote = note;
  state.mode = 'debrief';
  sfx.fanfare();
}

function crash(title, note) {
  if (state.mode === 'crash') return;
  state.mode = 'crash'; state.crashTimer = 2.6;
  state.crashTitle = title; state.crashNote = note;
  state.plane.engineOn = false; shake = 1;
  sfx.thud(true);
  const m = MISSIONS[state.mission];
  if (m) state.log.push({ ok: false, label: `${m.title} — not completed`, points: 0, detail: note });
  for (let i = state.mission + 1; i < MISSIONS.length; i++) {
    state.log.push({ ok: false, label: `${MISSIONS[i].title} — never flown`, points: 0 });
  }
}

// ---- flight model ---------------------------------------------------------------
function readControls(dt) {
  const input = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brake: false };
  if (held('ArrowUp')) input.pitch += 1;
  if (held('ArrowDown')) input.pitch -= 1;
  if (held('ArrowLeft', 'KeyA')) input.roll -= 1;
  if (held('ArrowRight', 'KeyD')) input.roll += 1;
  if (held('KeyQ')) input.yaw -= 1;
  if (held('KeyE')) input.yaw += 1;
  if (held('KeyW', 'ShiftLeft', 'ShiftRight')) input.throttle += 1;
  if (held('KeyS', 'ControlLeft', 'ControlRight')) input.throttle -= 1;
  if (held('KeyB')) input.brake = true;
  if (mouse.steer && now() - mouse.movedAt < 6) {
    input.roll += clamp((mouse.x - 640) / 330, -1, 1);
    input.pitch += clamp((360 - mouse.y) / 260, -1, 1);
  }
  input.pitch = clamp(input.pitch, -1, 1);
  input.roll = clamp(input.roll, -1, 1);
  return input;
}

function updatePlane(dt, input) {
  const p = state.plane;
  p.throttle = clamp(p.throttle + input.throttle * dt * 0.55, 0, 1);
  if (p.fuel <= 0) { p.fuel = 0; if (p.engineOn) { p.engineOn = false; say('Fuel exhausted — engine out. Glide her home!', 6); } }
  if (p.engineOn) p.fuel = Math.max(0, p.fuel - dt * (0.07 + p.throttle * 0.21));
  p.gear += clamp(p.gearTarget - p.gear, -dt * 0.55, dt * 0.55);

  const stallSpeed = p.flaps ? 20.5 : 24.5;
  const stalled = !p.onGround && p.speed < stallSpeed;

  if (p.onGround) {
    p.roll += (0 - p.roll) * dt * 5;
    p.pitch += ((input.pitch > 0 && p.speed > 26 ? 0.16 : 0) - p.pitch) * dt * 2.4;
    p.heading += (input.yaw * 0.5 + input.roll * 0.35) * clamp(p.speed / 22, 0, 1) * dt;
    const accel = (p.engineOn ? p.throttle * 11.5 : 0) - 0.55 - p.speed * 0.012
      - (input.brake ? 7.5 : 0) - (p.flaps ? 0.5 : 0);
    p.speed = Math.max(0, p.speed + accel * dt);
    p.vspeed = 0;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += -Math.cos(p.heading) * p.speed * dt;
    const gy = Math.max(heightAt(p.x, p.z), 0);
    p.y = gy + 2.4;
    if (p.speed > 29 && p.pitch > 0.07) {
      p.onGround = false; state.serviced = false;
      say('Airborne! Gear up with G when you are climbing away.', 4);
    }
    if (p.speed < 2.5 && onRunway(p.x, p.z)) onStoppedOnRunway();
    if (heightAt(p.x, p.z) < -2 && p.speed > 6) crash('Into the drink', 'She rolled off the shore into the sea.');
    return;
  }

  // Airborne.
  p.roll = clamp(p.roll + input.roll * dt * 1.85, -1.18, 1.18);
  if (input.roll === 0) p.roll -= p.roll * dt * 0.85;
  p.pitch = clamp(p.pitch + input.pitch * dt * 0.66, -0.62, 0.55);
  if (input.pitch === 0) p.pitch -= p.pitch * dt * 0.22;
  if (stalled) p.pitch = clamp(p.pitch - dt * 0.55, -0.62, 0.55);

  const turnRate = Math.sin(p.roll) * 15.5 / Math.max(p.speed, 26) + input.yaw * 0.16;
  p.heading = angleWrap(p.heading + turnRate * dt);

  const thrust = p.engineOn ? p.throttle * 13.2 : 0;
  const drag = 0.0039 * p.speed * p.speed + (p.flaps ? 1.15 : 0) + (p.gear > 0.5 ? 0.55 : 0);
  p.speed = clamp(p.speed + (thrust - drag - Math.sin(p.pitch) * 9.8) * dt, 6, 86);

  const sink = stalled ? (stallSpeed - p.speed) * 0.85 : 0;
  p.vspeed = Math.sin(p.pitch) * p.speed - sink;
  p.x += Math.sin(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.z += -Math.cos(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.y += p.vspeed * dt;
  if (p.y > 1150) { p.y = 1150; say('That is quite high enough — the mail is down there.', 3); }

  state.warning = stalled ? '⚠ STALL — nose down, add power'
    : p.fuel < 14 && p.engineOn ? '⚠ LOW FUEL'
    : p.damage > 70 ? '⚠ AIRFRAME CRITICAL' : '';
  if (state.warning && now() - lastWarnSfx > 1.6) { lastWarnSfx = now(); sfx.warn(); }
  if (stalled) shake = Math.max(shake, 0.35);

  const ground = heightAt(p.x, p.z);
  if (p.y <= Math.max(ground, 0) + 2.4) touchdown(ground);
}

function touchdown(ground) {
  const p = state.plane;
  const sink = -p.vspeed;
  const onStrip = onRunway(p.x, p.z);
  const headingErr = Math.abs(angleWrap(p.heading));
  if (ground < -2) { crash('Ditched in the sea', 'The Marigold crew fished you out, eventually.'); sfx.splash(); return; }
  const gentle = sink < 6.2 && p.speed < 47 && Math.abs(p.roll) < 0.38;
  if (!gentle || p.gear < 0.85) {
    if (p.gear < 0.85 && sink < 4 && onStrip) {
      p.damage += 45; shake = 0.8; sfx.thud(true);
      say('Belly landing! She is scraping down the strip…', 5);
      p.onGround = true; p.speed *= 0.55; p.y = ground + 2.4;
      if (p.damage >= 100) crash('Written off', 'The belly landing tore her apart.');
      return;
    }
    crash(sink >= 6.2 ? 'Came down too hard' : 'Cartwheeled on touchdown',
      `Sink ${Math.round(sink * 197)} fpm at ${Math.round(p.speed * 1.94)} knots was more than she could take.`);
    return;
  }
  p.onGround = true; p.y = ground + 2.4; p.pitch = 0;
  const hard = sink > 3.6;
  if (hard) { p.damage += Math.round((sink - 3.6) * 9); shake = 0.55; }
  sfx.thud(hard);
  state.touchdown = { sink, centre: Math.abs(p.x - RUNWAY.x), speed: p.speed, headingErr, onStrip };
  if (onStrip) {
    say(hard ? 'Firm arrival — brake with B and roll to a stop.' : 'Greaser! Brake with B and roll to a stop.', 5);
  } else {
    p.damage += 16;
    say('Rough-field landing. She is bent but whole — throttle up to fly out, or R to restart.', 6);
  }
  if (p.damage >= 100) crash('Broke her back', 'One landing too many for the old airframe.');
}

function onStoppedOnRunway() {
  const p = state.plane;
  if (state.mission === 3 && state.touchdown) {
    const t = state.touchdown;
    const quality = t.sink < 1.6 && t.centre < 9 ? ['greaser', 330]
      : t.sink < 3.2 ? ['smooth arrival', 270] : ['firm but fair', 200];
    const centreBonus = Math.max(0, 40 - Math.round(t.centre * 2));
    completeMission({
      ok: true, label: `Landing at Amber Field — ${quality[0]}`,
      points: quality[1] + centreBonus,
      detail: `Sink ${Math.round(t.sink * 197)} fpm, ${Math.round(t.centre)} m off the centreline.`,
    });
    const fuelBonus = Math.round(p.fuel * 2.2);
    const timeBonus = Math.max(0, 240 - Math.round(state.time / 3));
    finishFlight('Home before dark',
      'Every job done and ACA-7 tied down at Amber Field. The kettle is on.',
      { ok: true, label: 'Fuel and time bonus', points: fuelBonus + timeBonus,
        detail: `${Math.round(p.fuel)}% fuel remaining, home in ${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}.` });
  } else if (!state.serviced && state.time > 20) {
    state.serviced = true;
    p.fuel = 100; p.damage = Math.max(0, p.damage - 45); p.engineOn = true;
    say('Serviced at Amber Field: fuel full, dents hammered out. Off you go again.', 6);
    radio('Amber Tower: topped up and patched. The evening is still young.');
  }
}

// ---- missions -------------------------------------------------------------------
function updateMissions(dt) {
  const p = state.plane;
  const m = MISSIONS[state.mission];
  if (!m) return;

  if (m.id === 'rings') {
    const ring = RINGS[state.ring];
    if (ring && !p.onGround) {
      const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
      if (d < ring.r - 2) {
        const centreBonus = Math.round(Math.max(0, (ring.r - d)) * 1.6);
        const pts = 130 + centreBonus;
        state.ringPoints += pts; state.bestRing = Math.min(state.bestRing, d);
        state.score += pts; state.ring++;
        sfx.ring();
        if (state.ring >= RINGS.length) {
          state.log.push({ ok: true, label: 'Ring run — 6 of 6 threaded', points: 0,
            detail: `Worth ${state.ringPoints} points in all; closest pass ${Math.round(state.bestRing)} m from centre.` });
          state.mission++;
          state.objectiveText = MISSIONS[1].brief;
          say('Ring run complete! Next: cargo for Kestrel Meadow.', 5);
          radio('Amber Tower: beautiful flying. Crate is aboard — Kestrel Meadow is waiting.');
        } else {
          say(`Ring ${state.ring} threaded! +${pts} — next is ${RINGS[state.ring].label}.`, 4);
          state.objectiveText = `Ring ${state.ring + 1} of 6 — ${RINGS[state.ring].label}.`;
        }
      }
    }
  } else if (m.id === 'cargo' && state.crate && !state.crate.landed) {
    const c = state.crate;
    c.vy = Math.max(c.vy - 9.8 * dt * 0.55, -8.5); // parachute terminal velocity
    c.vx += (6.5 - c.vx) * dt * 0.8;               // evening breeze pushes east
    c.vz += (0 - c.vz) * dt * 0.8;
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    const gy = Math.max(heightAt(c.x, c.z), 0);
    if (c.y <= gy + 2) {
      c.landed = true; c.y = gy + 2;
      const d = Math.hypot(c.x - PLACES.meadow.x, c.z - PLACES.meadow.z);
      const inSea = heightAt(c.x, c.z) < -2;
      const pts = inSea ? 0 : d <= 18 ? 400 : d <= 46 ? 320 : d <= 115 ? 190 : 70;
      if (inSea) sfx.splash(); else sfx.cargo();
      completeMission({
        ok: pts >= 190, label: inSea ? 'Cargo drop — lost at sea' : 'Cargo drop — on Kestrel Meadow',
        points: pts, detail: inSea ? 'The crate went swimming.' : `Crate landed ${Math.round(d)} m from the mark.`,
      }, MISSIONS[2].brief);
      say(inSea ? 'The crate splashed into the sea…' : `Cargo delivered, ${Math.round(d)} m from the mark! +${pts}`, 5);
    }
  } else if (m.id === 'rescue') {
    const d = Math.hypot(p.x - PLACES.boat.x, p.z - PLACES.boat.z);
    if (!p.onGround && d < 270 && p.y < 170) {
      state.rescueTimer += dt;
      state.objectiveText = `That is her — orange flag! Stay low and close… ${Math.ceil(4 - state.rescueTimer)}`;
      if (state.rescueTimer >= 4) {
        completeMission({
          ok: true, label: 'FV Marigold spotted and circled', points: 350,
          detail: 'Crew waved; lifeboat launched from Port Amber.',
        }, MISSIONS[3].brief);
        say('Marigold found! Lifeboat away. Now bring her home to Amber Field.', 6);
      }
    } else {
      state.rescueTimer = Math.max(0, state.rescueTimer - dt * 0.7);
      if (d < 900) state.objectiveText = 'Search area below — look for the orange flag, then circle low (under 170 m).';
    }
  }
}

function dropCargo() {
  const p = state.plane;
  if (MISSIONS[state.mission]?.id !== 'cargo') { say('No cargo aboard for dropping just now.', 3); return; }
  if (state.crate) { say('The crate is already away.', 3); return; }
  if (p.onGround) { say('You are on the ground — the meadow is that way.', 3); return; }
  state.crate = {
    x: p.x, y: p.y - 4, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.82, vy: p.vspeed - 2,
    vz: -Math.cos(p.heading) * p.speed * 0.82, landed: false,
  };
  say('Crate away — parachute open. Mind the eastward drift!', 4);
  sfx.cargo();
}

// ---- per-frame actions from one-shot keys ----------------------------------------
function handleActions(pressed, clicked) {
  if (pressed.has('KeyN')) { setMuted(!isMuted()); say(isMuted() ? 'Sound off' : 'Sound on', 2); }
  if (state.mode === 'title') {
    if (pressed.has('Enter') || clicked) startFlight();
    return;
  }
  if (state.mode === 'debrief') {
    if (pressed.has('Enter') || pressed.has('KeyR') || clicked) startFlight();
    return;
  }
  if (pressed.has('KeyP') || pressed.has('Escape')) {
    state.mode = state.mode === 'pause' ? 'play' : 'pause';
    sfx.click();
  }
  if (state.mode !== 'play') return;
  if (pressed.has('KeyR')) startFlight();
  if (pressed.has('KeyC')) { state.cockpit = !state.cockpit; say(state.cockpit ? 'Cockpit view' : 'Chase view', 2); }
  if (pressed.has('KeyM')) { mouse.steer = !mouse.steer; say(mouse.steer ? 'Mouse steering ON — move to bank and climb' : 'Mouse steering off', 3); }
  if (pressed.has('KeyG')) {
    const p = state.plane;
    p.gearTarget = p.gearTarget > 0.5 ? 0 : 1;
    say(p.gearTarget ? 'Gear coming down…' : 'Gear coming up…', 2.5); sfx.gear();
  }
  if (pressed.has('KeyF')) {
    state.plane.flaps = !state.plane.flaps;
    say(state.plane.flaps ? 'Flaps down — slower, draggier, kinder stall' : 'Flaps up', 2.5); sfx.click();
  }
  if (pressed.has('Space')) dropCargo();
  if (clicked && MISSIONS[state.mission]?.id === 'cargo') dropCargo();
  if (pressed.has('WheelUp')) state.plane.throttle = clamp(state.plane.throttle + 0.07, 0, 1);
  if (pressed.has('WheelDown')) state.plane.throttle = clamp(state.plane.throttle - 0.07, 0, 1);
}

// ---- rendering --------------------------------------------------------------------
function render(time, input) {
  const p = state.plane;
  const camPitch = clamp(p.pitch * 0.62 - 0.045, -0.5, 0.42);
  const cam = makeCamera(p.x, p.y, p.z, p.heading, camPitch, state.cockpit && state.mode !== 'title');
  if (shake > 0.01) {
    cam.x += (Math.random() - 0.5) * shake * 1.6;
    cam.y += (Math.random() - 0.5) * shake * 1.6;
  }
  drawSky(ctx, cam, time);
  drawTerrain(ctx, cam, time);
  drawScenery(ctx, cam, time);

  // Mission furniture in the world.
  const m = MISSIONS[state.mission];
  if (state.mode !== 'title') {
    RINGS.forEach((ring, i) => {
      if (m?.id === 'rings') {
        drawRing(ctx, cam, ring, m?.id === 'rings' && i === state.ring, time, i < state.ring);
      }
    });
    if (m?.id === 'cargo') drawCargoTarget(ctx, cam, time);
    if (m?.id === 'rescue') drawSearchArea(ctx, cam, time);
    drawCrate(ctx, cam, state.crate);
  }

  // Exhaust puffs + speed streaks.
  for (const puff of puffs) {
    const pp = project(cam, puff.x, puff.y, puff.z);
    if (!pp) continue;
    ctx.fillStyle = `rgba(245,235,220,${puff.life * 0.16})`;
    ctx.beginPath(); ctx.arc(pp.x, pp.y, clamp(pp.s * (3 + (1 - puff.life) * 7), 2, 30), 0, 7); ctx.fill();
  }
  if (!state.cockpit) drawPlaneShadow(ctx, cam, p);
  if (p.speed > 50 && state.mode === 'play') {
    ctx.strokeStyle = `rgba(255,246,230,${clamp((p.speed - 50) / 160, 0, 0.3)})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + time * 0.7;
      const r0 = 330 + ((i * 137 + Math.floor(time * 9) * 61) % 190);
      ctx.beginPath();
      ctx.moveTo(640 + Math.cos(a) * r0, 350 + Math.sin(a) * r0 * 0.62);
      ctx.lineTo(640 + Math.cos(a) * (r0 + 46), 350 + Math.sin(a) * (r0 + 46) * 0.62);
      ctx.stroke();
    }
  }

  if (state.cockpit && state.mode !== 'title') drawCockpit(ctx, p, time, input);
  else {
    const swayX = state.mode === 'debrief' ? -452 : clamp(-input.roll * 14, -20, 20);
    drawPlane(ctx, p, time, { swayX, swayY: state.mode === 'debrief' ? 88 : 0, scale: state.mode === 'debrief' ? 0.72 : 1 });
  }

  // Vignette for the golden-hour photograph feel.
  const vig = ctx.createRadialGradient(640, 360, 420, 640, 360, 860);
  vig.addColorStop(0, 'rgba(60,30,10,0)'); vig.addColorStop(1, 'rgba(60,30,10,0.30)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, 1280, 720);

  if (state.mode === 'title') { drawTitle(ctx, time); return; }
  const objective = objectivePoint(state);
  if (state.mode !== 'debrief') drawHud(ctx, state, objective);
  if (state.mode === 'play') drawObjectiveMarker(ctx, cam, p, objective, project);
  if (state.mode === 'pause') drawPause(ctx);
  if (state.mode === 'crash') drawCrashBanner(ctx, state);
  if (state.mode === 'debrief') drawDebrief(ctx, state);
}

// Title-screen autopilot: a lazy circuit over the east coast behind the panel.
function updateTitle(dt, time) {
  titleAngle += dt * 0.045;
  const p = state.plane;
  const cx = 900, cz = -100, r = 1750;
  p.x = cx + Math.cos(titleAngle) * r;
  p.z = cz + Math.sin(titleAngle) * r;
  p.y = 330 + Math.sin(time * 0.24) * 42;
  p.heading = bearingOf(-Math.sin(titleAngle), Math.cos(titleAngle));
  p.roll = -0.34; p.pitch = Math.cos(time * 0.24) * 0.05;
  p.speed = 54; p.throttle = 0.7; p.gear = 0; p.gearTarget = 0;
  p.engineOn = true; p.onGround = false; p.vspeed = 0;
}

// ---- boot + loop --------------------------------------------------------------------
initInput(canvas, initAudio);
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName && applyShot(state, shotName)) {
  state.messageUntil = 1e9; state.radioUntil = 1e9;
}
window.__amberCoast = { state, startFlight, dropCargo }; // playtest hook

let last = performance.now() / 1000;
function frame() {
  requestAnimationFrame(frame);
  const t = performance.now() / 1000;
  let dt = Math.min(t - last, 0.05);
  last = t;
  const { pressed, clicked } = drainPressed();
  if (!state.shot) handleActions(pressed, clicked);
  const input = readControls(dt);
  shake = Math.max(0, shake - dt * 1.7);

  if (state.shot) {
    render(14.25 + (t % 2), input); // held pose, living prop/clouds
    return;
  }
  if (state.mode === 'title') updateTitle(dt, t);
  else if (state.mode === 'play') {
    state.time += dt;
    updatePlane(dt, input);
    if (state.mode === 'play') updateMissions(dt);
    // Exhaust puffs while the engine works.
    if (state.plane.engineOn && state.plane.throttle > 0.25 && Math.random() < 0.5) {
      const p = state.plane;
      puffs.push({ x: p.x - Math.sin(p.heading) * 9, y: p.y - 1, z: p.z + Math.cos(p.heading) * 9, life: 1 });
    }
  } else if (state.mode === 'crash') {
    state.crashTimer -= dt;
    state.plane.speed = Math.max(0, state.plane.speed - dt * 30);
    if (state.crashTimer <= 0) {
      state.debriefTitle = 'The evening ends early';
      state.debriefNote = 'ACA-7 will fly again — the insurance man has been telephoned.';
      state.mode = 'debrief';
    }
  }
  for (let i = puffs.length - 1; i >= 0; i--) {
    puffs[i].life -= dt * 0.9; puffs[i].y += dt * 3;
    if (puffs[i].life <= 0) puffs.splice(i, 1);
  }
  updateEngine(state.plane.throttle, state.plane.speed,
    state.plane.engineOn && (state.mode === 'play' || state.mode === 'title'));
  render(t, input);
}
requestAnimationFrame(frame);
