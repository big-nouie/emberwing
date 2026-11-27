// 6-Sortie EmberWing Campaign Manager, world/aircraft specs, waypoint guidance, and ATC radio callouts.

import { lakeCenterX } from '../world/alpine-terrain.js';

export const WORLD = { size: 4600, halfSize: 2300, gridRes: 192, waterLevel: 0, gravity: 9.81, simStep: 1 / 60, sunDir: [-0.36, 0.25, -0.90] };
export const RUNWAY = { centerX: 520, centerZ: 740, elevation: 44, length: 560, width: 44, thresholdZ: 1020, farEndZ: 460, papiZ: 925, papiX: 490, glideslopeDeg: 4.5 };
export const AIRCRAFT = {
  emptyMass: 12800, maxWaterMass: 6100, maxFuelMass: 2400, wingArea: 100, maxThrust: 66000,
  stallSpeedClean: 35, maxSpeed: 112, rollRate: 1.55, pitchRate: 1.05, yawRate: 0.58,
  scoopMaxAlt: 9.5, scoopMinSpeed: 26, scoopMaxSpeed: 68, scoopMaxBankDeg: 18,
  scoopFillRate: 0.24, dropFlowRate: 0.42, fuelBurnIdle: 0.00055, fuelBurnFull: 0.0022,
};
export const UNITS = { msToKnots: 1.94384, mToFeet: 3.28084, msToFpm: 196.8504, radToDeg: 180 / Math.PI, degToRad: Math.PI / 180 };
export const COLORS = { hudPrimary: '#76ffb4', hudAmber: '#ffbe4f', hudCyan: '#5ee6ff', hudDanger: '#ff524f', hudDim: 'rgba(118,255,180,0.45)', panelBorder: 'rgba(128,232,194,0.38)' };

export const PHASE_DROP = 'DROP', PHASE_SCOOP = 'SCOOP', PHASE_APPROACH = 'APPROACH', PHASE_COMPLETE = 'COMPLETE';

const fz = (id, name, x, z, radius, cells, ringHeadingDeg) => ({ id, name, x, z, radius, cells, ringHeadingDeg });

export const SORTIES = [
  {
    id: 1, code: 'SORTIE 1/6', name: 'Pine Ridge Containment', twilight: 0, windX: 3.2, windZ: -1.8, startFuel: 1, startWater: 1, spreadRate: 0.0055,
    radio: 'TOWER: WIND 241/07KT · PINE RIDGE FRONT ACTIVE', spawn: { x: -240, y: 145, z: 320, headingDeg: 18, speed: 66 },
    fires: [fz('A', 'PINE RIDGE', -340, -470, 135, 11, 350), fz('B', 'CEDAR SPUR', 355, -610, 130, 10, 25)],
  },
  {
    id: 2, code: 'SORTIE 2/6', name: 'Pinehaven Town Defense', twilight: 0, windX: 5.5, windZ: -2.9, startFuel: 0.94, startWater: 0.86, spreadRate: 0.0068,
    radio: 'TOWER: WIND 241/12KT · CLEAR DROP ZONE A', spawn: { x: -190, y: 156, z: 240, headingDeg: 345, speed: 66 },
    fires: [fz('A', 'PINE RIDGE', -340, -470, 138, 12, 345), fz('B', 'NORTH OVERLOOK', -460, -780, 125, 10, 335), fz('C', 'CEDAR SPUR', 355, -610, 130, 10, 25)],
  },
  {
    id: 3, code: 'SORTIE 3/6', name: 'Crosswind Gorge Scoop', twilight: 0, windX: 7.4, windZ: 2, startFuel: 0.86, startWater: 0.42, spreadRate: 0.0075,
    radio: 'OPS: SCOOPING EMERALD LAKE · WATCH BRIDGE CLEARANCE', spawn: { x: -40, y: 80, z: 420, headingDeg: 348, speed: 60 },
    fires: [fz('A', 'PINE RIDGE', -340, -470, 135, 11, 350), fz('B', 'NORTH GORGE', 310, -760, 135, 11, 40), fz('C', 'EAGLE BENCH', -480, -290, 130, 10, 330)],
  },
  {
    id: 4, code: 'SORTIE 4/6', name: 'Canyon Thermal Storm', twilight: 0.25, windX: -7.8, windZ: -5.2, startFuel: 0.78, startWater: 0.75, spreadRate: 0.0092,
    radio: 'DISPATCH: SEVERE THERMALS OVER REDWOOD CREST', spawn: { x: 110, y: 155, z: 480, headingDeg: 342, speed: 68 },
    fires: [fz('A', 'REDWOOD CREST', -240, -720, 145, 12, 10), fz('B', 'GRANITE SADDLE', 390, -420, 135, 11, 35), fz('C', 'EAGLE BENCH', -490, -310, 130, 11, 320), fz('D', 'SOUTH RIDGE', -370, 180, 120, 10, 210)],
  },
  {
    id: 5, code: 'SORTIE 5/6', name: 'Bridge Smoke Corridor', twilight: 0.55, windX: 9.8, windZ: -3.6, startFuel: 0.80, startWater: 0.90, spreadRate: 0.0102,
    radio: 'TOWER: LOW VISIBILITY AT GORGE SPAN · MONITOR AGL', spawn: { x: -90, y: 175, z: 580, headingDeg: 5, speed: 68 },
    fires: [fz('A', 'GORGE WEST', -355, -530, 140, 12, 350), fz('B', 'GORGE EAST', 245, -550, 135, 11, 20), fz('C', 'HIGH SADDLE', 50, -960, 145, 12, 355), fz('D', 'PINEHAVEN RIM', -460, -210, 130, 11, 335)],
  },
  {
    id: 6, code: 'SORTIE 6/6', name: 'Twilight PAPI Emergency Return', twilight: 1, windX: 8.2, windZ: -3.4, startFuel: 0.56, startWater: 0.25, spreadRate: 0.011,
    radio: 'TOWER: RUNWAY 36 PAPI LIT · CLEARED TO LAND', spawn: { x: 180, y: 165, z: 880, headingDeg: 325, speed: 62 },
    fires: [fz('A', 'AIRSTRIP FLANK', 260, 240, 120, 10, 30), fz('B', 'PINE RIDGE', -320, -520, 140, 12, 0), fz('C', 'CEDAR SPUR', 375, -590, 135, 11, 25)],
  },
];

export function createCampaignManager() {
  let idx = 0, elapsed = 0, score = 0, phase = PHASE_DROP, wp = null, rings = [];
  let twOver = null, radOver = null, lastLdg = '';
  const getSortie = () => SORTIES[idx];

  function resetSortie(i) {
    idx = ((i % SORTIES.length) + SORTIES.length) % SORTIES.length;
    elapsed = 0; phase = PHASE_DROP; wp = null; rings = []; twOver = null; radOver = null;
    return getSortie();
  }

  function update(dt, fl, fire) {
    elapsed += dt;
    const cont = fire.getContainment(), near = fire.getNearestActiveSector(fl.pos[0], fl.pos[2]);
    if (fl.landed && cont >= 0.99) phase = PHASE_COMPLETE;
    else if (cont >= 0.99 || fl.fuel < 0.16 || fl.hull < 0.30) phase = PHASE_APPROACH;
    else if (fl.water < 0.14 && near) phase = PHASE_SCOOP;
    else phase = near ? PHASE_DROP : PHASE_APPROACH;

    rings = [];
    if (phase === PHASE_DROP && near) {
      const hr = near.ringHeadingDeg * UNITS.degToRad, ry = near.y + 72;
      wp = { kind: 'FIRE', shortLabel: `FIRE ${near.id}`, label: `DROP ZONE ${near.id} · ${near.name}`, pos: [near.x, ry, near.z], color: [1, 0.62, 0.12, 0.95], hudColor: '#ffad3b' };
      rings.push(
        { pos: [near.x - Math.sin(hr) * 185, ry + 14, near.z + Math.cos(hr) * 185], yawRad: hr, radius: 28, color: [1, 0.76, 0.20, 0.92] },
        { pos: [near.x, ry, near.z], yawRad: hr, radius: 32, color: [1, 0.48, 0.10, 0.95] },
      );
    } else if (phase === PHASE_SCOOP) {
      const sz = Math.max(-440, Math.min(460, fl.pos[2] - 280)), sx = lakeCenterX(sz);
      wp = { kind: 'SCOOP', shortLabel: 'LAKE SCOOP', label: 'EMERALD LAKE · SCOOP RUN (GEAR UP)', pos: [sx, 16, sz], color: [0.22, 0.88, 1, 0.90], hudColor: '#4be8ff' };
      rings.push(
        { pos: [sx, 18, sz], yawRad: 0, radius: 26, color: [0.24, 0.90, 1, 0.88] },
        { pos: [lakeCenterX(sz - 260), 12, sz - 260], yawRad: 0, radius: 24, color: [0.24, 0.90, 1, 0.72] },
      );
    } else {
      const gs = Math.tan(RUNWAY.glideslopeDeg * UNITS.degToRad);
      [880, 520, 220].forEach((d, i) => rings.push({ pos: [RUNWAY.centerX, RUNWAY.elevation + d * gs + 4, RUNWAY.papiZ + d], yawRad: 0, radius: 20 + i * 2, color: [0.28, 1, 0.56, 0.84 - i * 0.08] }));
      wp = { kind: 'RUNWAY', shortLabel: 'RWY 36', label: cont >= 0.99 ? 'RWY 36 FINAL · GEAR (G) & FLAPS (F)' : 'RTB SERVICE · RUNWAY 36 APPROACH', pos: [RUNWAY.centerX, RUNWAY.elevation + 16, RUNWAY.thresholdZ], color: [0.28, 1, 0.56, 0.92], hudColor: '#56ff9b' };
    }
    if (fl.landingGrade) lastLdg = `${getSortie().code} · LAST LDG -${fl.landingGrade.fpm} FPM (GRADE ${fl.landingGrade.grade}) · FUEL ${Math.round(fl.fuel * 100)}%`;
    score = fire.getScore() + (fl.landingGrade ? fl.landingGrade.score * 10 : 0);
  }

  return {
    getSortie, getSortieIndex: () => idx, getSortieCount: () => SORTIES.length,
    getPhase: () => phase, getElapsed: () => elapsed, getScore: () => score,
    getWaypoint: () => wp, getRings: () => rings,
    getTwilight: () => (twOver !== null ? twOver : getSortie().twilight), setTwilight: (v) => { twOver = v; },
    getRadioCallout: () => (radOver !== null ? radOver : getSortie().radio), setRadioCallout: (m) => { radOver = m; },
    getLastLandingBadge: () => lastLdg, setLastLandingBadge: (s) => { lastLdg = s; },
    update, resetSortie, nextSortie: () => resetSortie(idx + 1),
  };
}
