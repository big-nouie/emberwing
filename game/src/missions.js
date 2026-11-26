// Sortie & mission progression manager for EmberWing.
// Coordinates the 4-phase aerial firefighting loop:
//   DROP_FIRE -> SCOOP_LAKE -> APPROACH_RUNWAY -> SORTIE_COMPLETE
// and generates live 3D aerial target rings & glideslope corridor gates for the renderer and HUD.

import { RUNWAY, SORTIES, UNITS, WORLD } from './config.js';
import { lakeCenterX } from './terrain.js';

export const PHASE_DROP = 'DROP';
export const PHASE_SCOOP = 'SCOOP';
export const PHASE_APPROACH = 'APPROACH';
export const PHASE_COMPLETE = 'COMPLETE';

export function createMissionManager() {
  let sortieIndex = 0;
  let elapsed = 0;
  let totalScore = 0;
  let phase = PHASE_DROP;
  let activeWaypoint = null;
  let rings = [];

  function getSortie() {
    return SORTIES[sortieIndex];
  }

  function resetSortie(index) {
    sortieIndex = ((index % SORTIES.length) + SORTIES.length) % SORTIES.length;
    elapsed = 0;
    phase = PHASE_DROP;
    activeWaypoint = null;
    rings = [];
    return getSortie();
  }

  /**
   * Updates active mission phase, 3D target ring gates, and tactical waypoint guidance
   * based on wildfire containment, water tank level, fuel reserve, and landing status.
   */
  function update(dt, flight, fireSystem) {
    elapsed += dt;
    const containment = fireSystem.getContainment();
    const nearestFire = fireSystem.getNearestActiveSector(flight.pos[0], flight.pos[2]);

    if (flight.landed && containment >= 0.99) {
      phase = PHASE_COMPLETE;
    } else if (containment >= 0.99 || flight.fuel < 0.16 || flight.hull < 0.30) {
      phase = PHASE_APPROACH;
    } else if (flight.water < 0.14 && nearestFire) {
      phase = PHASE_SCOOP;
    } else if (nearestFire) {
      phase = PHASE_DROP;
    } else {
      phase = PHASE_APPROACH;
    }

    rings = [];

    if (phase === PHASE_DROP && nearestFire) {
      // Position glowing amber aerial drop-corridor rings cleanly above the fire ridge & smoke base
      const hdgRad = nearestFire.ringHeadingDeg * UNITS.degToRad;
      const ringY = nearestFire.y + 72;
      activeWaypoint = {
        kind: 'FIRE',
        label: `DROP ZONE ${nearestFire.id} · ${nearestFire.name}`,
        shortLabel: `FIRE ${nearestFire.id}`,
        pos: [nearestFire.x, ringY, nearestFire.z],
        color: [1.0, 0.62, 0.12, 0.95],
        hudColor: '#ffad3b',
      };
      // Lead-in gate + primary drop gate right over the flame front
      rings.push({
        pos: [nearestFire.x - Math.sin(hdgRad) * 185, ringY + 14, nearestFire.z + Math.cos(hdgRad) * 185],
        yawRad: hdgRad,
        radius: 28,
        color: [1.0, 0.76, 0.20, 0.92],
      });
      rings.push({
        pos: [nearestFire.x, ringY, nearestFire.z],
        yawRad: hdgRad,
        radius: 32,
        color: [1.0, 0.48, 0.10, 0.95],
      });
    } else if (phase === PHASE_SCOOP) {
      // Guide pilot down to a clean straight scooping run along Emerald Lake
      const scoopZ = Math.max(-520, Math.min(480, flight.pos[2] - 280));
      const scoopX = lakeCenterX(scoopZ);
      activeWaypoint = {
        kind: 'SCOOP',
        label: 'EMERALD LAKE · SCOOP RUN (GEAR UP)',
        shortLabel: 'LAKE SCOOP',
        pos: [scoopX, WORLD.waterLevel + 16, scoopZ],
        color: [0.22, 0.88, 1.0, 0.90],
        hudColor: '#4be8ff',
      };
      rings.push({
        pos: [scoopX, WORLD.waterLevel + 18, scoopZ],
        yawRad: 0,
        radius: 26,
        color: [0.24, 0.90, 1.0, 0.88],
      });
      rings.push({
        pos: [lakeCenterX(scoopZ - 260), WORLD.waterLevel + 12, scoopZ - 260],
        yawRad: 0,
        radius: 24,
        color: [0.24, 0.90, 1.0, 0.72],
      });
    } else {
      // Runway 36 PAPI glideslope approach gates descending along 4.5 deg path
      const gsTan = Math.tan(RUNWAY.glideslopeDeg * UNITS.degToRad);
      const gateDists = [880, 520, 220];
      for (let i = 0; i < gateDists.length; i += 1) {
        const d = gateDists[i];
        const gz = RUNWAY.papiZ + d;
        const gy = RUNWAY.elevation + d * gsTan + 4;
        rings.push({
          pos: [RUNWAY.centerX, gy, gz],
          yawRad: 0,
          radius: 20 + i * 2,
          color: [0.28, 1.0, 0.56, 0.82 - i * 0.08],
        });
      }
      activeWaypoint = {
        kind: 'RUNWAY',
        label: containment >= 0.99
          ? 'RWY 36 FINAL · GEAR (G) & FLAPS (F)'
          : 'RTB SERVICE · RUNWAY 36 APPROACH',
        shortLabel: 'RWY 36',
        pos: [RUNWAY.centerX, RUNWAY.elevation + 16, RUNWAY.thresholdZ],
        color: [0.28, 1.0, 0.56, 0.92],
        hudColor: '#56ff9b',
      };
    }

    totalScore = fireSystem.getScore() + (flight.landingGrade ? flight.landingGrade.score * 10 : 0);
  }

  return {
    getSortie,
    getSortieIndex: () => sortieIndex,
    getSortieCount: () => SORTIES.length,
    getPhase: () => phase,
    getElapsed: () => elapsed,
    getScore: () => totalScore,
    getWaypoint: () => activeWaypoint,
    getRings: () => rings,
    update,
    resetSortie,
    nextSortie: () => resetSortie(sortieIndex + 1),
  };
}
