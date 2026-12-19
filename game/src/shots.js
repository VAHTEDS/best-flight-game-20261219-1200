// Deterministic staged states for screenshots (?shot=cover|approach|mission|debrief).
// Each puts the plane, mission, HUD and light exactly where the photograph
// wants them; the render loop then holds the pose (prop and clouds still move).

export function applyShot(state, name) {
  const p = state.plane;
  const base = {
    mode: 'play', mission: 0, ring: 0, score: 0, time: 0,
    crate: null, rescueTimer: 0, warning: '', message: '', radio: '',
    messageUntil: 1e9, radioUntil: 1e9, objectiveText: '',
  };
  Object.assign(state, base);
  Object.assign(p, {
    pitch: 0.02, roll: 0, speed: 52, throttle: 0.72, fuel: 82, damage: 0,
    gear: 0, gearTarget: 0, flaps: false, engineOn: true, onGround: false, vspeed: 0,
  });

  if (name === 'cover') {
    // Banked toward ring 4 along the north coast, lighthouse country ahead.
    Object.assign(p, { x: 1973, y: 302, z: 434, heading: -2.37, roll: -0.42, pitch: 0.02, speed: 55 });
    Object.assign(state, { ring: 5, score: 785, time: 152,
      objectiveText: 'Ring 6 of 6 — over Port Amber rooftops, home stretch.',
      radio: 'Amber Tower: lovely evening for it, ACA-7.' });
  } else if (name === 'approach') {
    // Final approach to Amber Field, gear and flaps down, strip lights ahead.
    Object.assign(p, { x: -1022, y: 96, z: 1905, heading: 0.07, pitch: -0.055,
      speed: 34, throttle: 0.3, gear: 1, gearTarget: 1, flaps: true, fuel: 41, vspeed: -2.4 });
    Object.assign(state, { mission: 3, score: 1480, time: 402,
      objectiveText: 'Final approach, heading north. Gear down, flaps down — flare over the threshold.',
      message: 'Gear down · flaps down · runway in sight' });
  } else if (name === 'mission') {
    // Cargo away over Kestrel Meadow, crate under its parachute.
    Object.assign(p, { x: -380, y: 218, z: -905, heading: 1.33, roll: -0.2,
      pitch: 0.01, speed: 44, throttle: 0.58, fuel: 63 });
    Object.assign(state, { mission: 1, score: 920, time: 218,
      objectiveText: 'Cargo away! Watch the crate drift east on the evening breeze.',
      message: 'Crate away — parachute open',
      crate: { x: 185, y: 152, z: -762, vx: 17, vy: -8.5, vz: 1.5, landed: false } });
  } else if (name === 'debrief') {
    // Parked on Amber Field at dusk with the completed flight log.
    Object.assign(p, { x: -862, y: 18.4, z: 1190, heading: -0.44, pitch: 0, roll: 0,
      speed: 0, throttle: 0, gear: 1, gearTarget: 1, flaps: true, fuel: 37,
      engineOn: false, onGround: true });
    Object.assign(state, { mode: 'debrief', mission: 4, score: 2135, time: 468,
      debriefTitle: 'Home before dark',
      debriefNote: 'Every job done and ACA-7 tied down at Amber Field. The kettle is on.',
      log: [
        { ok: true, label: 'Ring run — 6 of 6 threaded', points: 920, detail: 'Cleanest through ring 4, dead centre.' },
        { ok: true, label: 'Cargo drop — on the meadow target', points: 360, detail: 'Crate landed 14 m from the mark.' },
        { ok: true, label: 'FV Marigold spotted and circled', points: 350, detail: 'Crew waved; lifeboat launched from Port Amber.' },
        { ok: true, label: 'Landing at Amber Field — greaser', points: 330, detail: 'Sink 180 fpm, on the centreline.' },
        { ok: true, label: 'Fuel and time bonus', points: 175, detail: '37% fuel remaining, home in 7:48.' },
      ] });
  } else {
    return false;
  }
  state.shot = name;
  return true;
}
