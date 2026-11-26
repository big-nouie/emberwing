// 6-DOF aerodynamic flight physics for the EW-415 amphibious water-bomber.
// Simulates airspeed, angle of attack, lift/drag/stall curves, flap/gear drag, water payload mass,
// crosswind & wildfire thermal updraft turbulence, lake hydroplane scooping, and runway touchdowns.

import { AIRCRAFT, RUNWAY, UNITS, WORLD } from './config.js';
import { basisFromEuler, clamp, shortestAngleRad, vec3Dot, vec3Length, wrapAngleDeg } from './math3d.js';
import { getTerrainHeight, isOnRunway, isOverWater } from './terrain.js';

export function createFlightState(sortie) {
  const headingRad = sortie.spawn.headingDeg * UNITS.degToRad;
  const speed = sortie.spawn.speed;
  return {
    pos: [sortie.spawn.x, sortie.spawn.y, sortie.spawn.z],
    vel: [Math.sin(headingRad) * speed, 0, -Math.cos(headingRad) * speed],
    heading: headingRad,
    pitch: 0.02,
    roll: 0,
    pitchRate: 0,
    rollRate: 0,
    yawRate: 0,

    throttle: 0.74,
    rpm: 0.74,
    propAngle: 0,
    flaps: 0,        // 0 or 1 (smoothly animated in flapsPos)
    flapsPos: 0,
    gear: 0,         // 0 (UP) or 1 (DOWN)
    gearPos: 0,
    brakes: false,

    fuel: sortie.startFuel,
    water: sortie.startWater,
    hull: 1.0,
    heat: 0,

    airspeed: speed,
    groundSpeed: speed,
    verticalSpeed: 0,
    altitudeAgl: 120,
    aoaDeg: 2.5,
    gForce: 1.0,

    stalling: false,
    scooping: false,
    dropping: false,
    onRunway: false,
    landed: false,
    crashed: false,
    crashReason: '',
    landingGrade: null,

    // Control surface deflection angles for visual feedback
    aileronCmd: 0,
    elevatorCmd: 0,
    rudderCmd: 0,

    // Turbulence and camera shake feedback
    turbulence: 0,
    waterSprayIntensity: 0,
    dropPulseTimer: 0,
    touchdownReport: null,
  };
}

/** Computes real-time PAPI glideslope state (4 lights: 'white' if above threshold, 'red' if below). */
export function evaluatePapi(pos) {
  const dz = pos[2] - RUNWAY.papiZ;
  if (dz <= 8) {
    return { active: false, lights: ['red', 'red', 'red', 'red'], angleDeg: 0 };
  }
  const dy = pos[1] - RUNWAY.elevation;
  const angleDeg = Math.atan2(dy, dz) * UNITS.radToDeg;
  // Standard 4-box PAPI bracket around nominal 4.5 deg alpine glideslope
  // Left-to-right (outer to inner): 5.3, 4.8, 4.2, 3.7 deg
  const thresholds = [5.3, 4.8, 4.2, 3.7];
  const lights = thresholds.map((t) => (angleDeg >= t ? 'white' : 'red'));
  return { active: true, lights, angleDeg };
}

/**
 * Advances the aircraft 6-DOF flight simulation by `dt` seconds.
 * Returns per-step events (dropVolume, scoopAmount, justLanded, justCrashed, fireHeat).
 */
export function stepFlightModel(state, controls, sortie, fireSystem, dt) {
  const events = {
    dropVolume: 0,
    scoopAmount: 0,
    justLanded: false,
    justCrashed: false,
    thermalStrength: 0,
    touchdownChirp: false,
  };

  if (state.crashed) {
    state.vel[0] *= Math.max(0, 1 - dt * 2.5);
    state.vel[1] = 0;
    state.vel[2] *= Math.max(0, 1 - dt * 2.5);
    state.rpm = Math.max(0, state.rpm - dt * 0.9);
    state.propAngle += dt * state.rpm * 26;
    state.dropping = false;
    state.scooping = false;
    return events;
  }

  // Smooth actuators for throttle, flaps, landing gear
  state.throttle = clamp(state.throttle + controls.throttleDelta * dt * 0.72, 0, 1);
  if (controls.throttleSet !== null) {
    state.throttle = clamp(controls.throttleSet, 0, 1);
  }
  if (controls.toggleFlaps) state.flaps = state.flaps > 0.5 ? 0 : 1;
  if (controls.toggleGear) state.gear = state.gear > 0.5 ? 0 : 1;
  state.brakes = controls.brakes;

  state.flapsPos += (state.flaps - state.flapsPos) * Math.min(1, dt * 3.5);
  state.gearPos += (state.gear - state.gearPos) * Math.min(1, dt * 3.2);

  // Fuel consumption & engine RPM spool
  const hasFuel = state.fuel > 0.001;
  const targetRpm = hasFuel ? 0.18 + state.throttle * 0.82 : 0.04;
  state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 3.4);
  state.propAngle += dt * (4 + state.rpm * 36);
  if (hasFuel && !state.landed) {
    const burn = AIRCRAFT.fuelBurnIdle + (AIRCRAFT.fuelBurnFull - AIRCRAFT.fuelBurnIdle) * state.throttle;
    state.fuel = Math.max(0, state.fuel - burn * dt);
  }

  // Wildfire thermal updraft & heat check
  const thermal = fireSystem.sampleThermalAt(state.pos[0], state.pos[1], state.pos[2]);
  events.thermalStrength = thermal.updraft;
  state.turbulence = clamp(thermal.turbulence + (state.scooping ? 0.35 : 0) + (state.stalling ? 0.45 : 0), 0, 1.5);
  if (thermal.heat > 0.05) {
    state.heat = clamp(state.heat + thermal.heat * dt * 0.55, 0, 1);
    state.hull = Math.max(0.05, state.hull - thermal.heat * dt * 0.09);
  } else {
    state.heat = Math.max(0, state.heat - dt * 0.35);
  }

  // Dynamic ambient wind vector (slightly stronger at higher ridges)
  const altWindScale = 0.72 + clamp(state.pos[1] / 260, 0, 0.55);
  const windX = sortie.windX * altWindScale;
  const windZ = sortie.windZ * altWindScale;
  const windY = thermal.updraft;

  // Compute aircraft body basis and airflow
  const basis = basisFromEuler(state.heading, state.pitch, state.roll);
  const relVx = state.vel[0] - windX;
  const relVy = state.vel[1] - windY;
  const relVz = state.vel[2] - windZ;
  const airspeed = Math.hypot(relVx, relVy, relVz);
  state.airspeed = airspeed;
  state.groundSpeed = Math.hypot(state.vel[0], state.vel[2]);
  state.verticalSpeed = state.vel[1];

  // Control authority scales smoothly with airspeed (responsive at all speeds, softer near stall)
  const ctrlAuth = clamp((airspeed - 12) / 36, 0.24, 1.12);
  const targetRollRate = controls.roll * AIRCRAFT.rollRate * ctrlAuth;
  const targetPitchRate = controls.pitch * AIRCRAFT.pitchRate * ctrlAuth;
  const targetYawRate = controls.yaw * AIRCRAFT.yawRate * ctrlAuth;

  state.aileronCmd = controls.roll;
  state.elevatorCmd = controls.pitch;
  state.rudderCmd = controls.yaw;

  // Mild thermal buffeting torque + natural aerodynamic damping
  const buffRoll = thermal.turbulence * Math.sin(state.propAngle * 0.27) * 0.22;
  const buffPitch = thermal.turbulence * Math.cos(state.propAngle * 0.21) * 0.14;

  state.rollRate += (targetRollRate + buffRoll - state.rollRate) * Math.min(1, dt * 6.5);
  state.pitchRate += (targetPitchRate + buffPitch - state.pitchRate) * Math.min(1, dt * 5.8);
  state.yawRate += (targetYawRate - state.yawRate) * Math.min(1, dt * 5.2);

  // Coordinated bank-to-turn yaw + rudder steering
  const bankTurnRate = !state.onRunway
    ? Math.sin(state.roll) * (WORLD.gravity / Math.max(32, airspeed)) * 1.18
    : 0;
  // Gentle auto-leveling tendency only when roll input is neutral and bank is tiny
  const rollStability = Math.abs(controls.roll) < 0.05 && Math.abs(state.roll) < 0.35
    ? -state.roll * 0.28
    : 0;

  state.roll = clamp(state.roll + (state.rollRate + rollStability) * dt, -1.28, 1.28);
  state.pitch = clamp(state.pitch + state.pitchRate * dt, -0.78, 0.72);
  state.heading = (state.heading + (bankTurnRate + state.yawRate) * dt) % (Math.PI * 2);
  if (state.heading < 0) state.heading += Math.PI * 2;

  // Recompute body frame after rotation
  const b2 = basisFromEuler(state.heading, state.pitch, state.roll);
  const vFwd = vec3Dot([relVx, relVy, relVz], b2.forward);
  const vUp = vec3Dot([relVx, relVy, relVz], b2.up);
  const vRight = vec3Dot([relVx, relVy, relVz], b2.right);

  // Angle of Attack (rad & deg)
  const aoaRad = Math.atan2(-vUp, Math.max(8, vFwd));
  state.aoaDeg = clamp(aoaRad * UNITS.radToDeg, -22, 32);

  // Stall evaluation (flaps lower stall speed noticeably)
  const stallSpeed = AIRCRAFT.stallSpeedClean * (1 - state.flapsPos * 0.22);
  const massRatio = 1 + (state.water * AIRCRAFT.maxWaterMass) / AIRCRAFT.emptyMass;
  const effectiveStallSpeed = stallSpeed * Math.sqrt(massRatio);
  state.stalling = !state.onRunway && !state.scooping && (airspeed < effectiveStallSpeed || state.aoaDeg > 17.5);

  if (state.stalling) {
    // Authentic aerodynamic stall nose-drop so pilot can recover by adding throttle & easing pitch
    state.pitch = clamp(state.pitch - dt * 0.42, -0.78, 0.72);
  }

  // Total aircraft mass (empty + fuel + live water load)
  const totalMass = AIRCRAFT.emptyMass + state.fuel * AIRCRAFT.maxFuelMass + state.water * AIRCRAFT.maxWaterMass;
  const rho = 1.14 * Math.exp(-Math.max(0, state.pos[1]) / 9200);
  const dynPress = 0.5 * rho * airspeed * airspeed;

  // Lift curve with flap camber boost and smooth post-stall decay
  let cl = 0.28 + aoaRad * 4.4 + state.flapsPos * 0.48;
  if (state.aoaDeg > 16) {
    const over = (state.aoaDeg - 16) / 14;
    cl *= clamp(1 - over * 0.58, 0.35, 1);
  }
  cl = clamp(cl, -0.8, 1.95);

  // Ground effect cushioning when flaring just above runway or lake
  const groundY = Math.max(WORLD.waterLevel, getTerrainHeight(state.pos[0], state.pos[2]));
  const agl = state.pos[1] - groundY;
  state.altitudeAgl = Math.max(0, agl);
  const groundEffect = 1 + 0.16 * clamp(1 - agl / 16, 0, 1);

  const liftMag = dynPress * AIRCRAFT.wingArea * cl * groundEffect;
  // Parasitic + induced + configuration drag
  const cd0 = 0.032 + state.flapsPos * 0.042 + state.gearPos * 0.022 + (state.scooping ? 0.055 : 0);
  const cd = cd0 + cl * cl * 0.048;
  const dragMag = dynPress * AIRCRAFT.wingArea * cd;

  // Twin-turboprop thrust (decreases slightly with high speed, drops to zero if fuel empty)
  const thrustFactor = hasFuel ? state.rpm * (1.08 - clamp(airspeed / 140, 0, 0.42)) : 0;
  const thrustMag = AIRCRAFT.maxThrust * thrustFactor;

  // Sum forces in world space
  const airDir = airspeed > 0.5 ? [relVx / airspeed, relVy / airspeed, relVz / airspeed] : b2.forward;
  let fx = b2.forward[0] * thrustMag + b2.up[0] * liftMag - airDir[0] * dragMag;
  let fy = b2.forward[1] * thrustMag + b2.up[1] * liftMag - airDir[1] * dragMag - totalMass * WORLD.gravity;
  let fz = b2.forward[2] * thrustMag + b2.up[2] * liftMag - airDir[2] * dragMag;

  // Strong directional weathercock stability (aligns velocity smoothly toward aircraft nose without stiff rails)
  const alignRate = state.onRunway ? 7.5 : (2.35 + state.flapsPos * 0.45);
  fx -= b2.right[0] * vRight * totalMass * alignRate * 0.65;
  fy -= b2.right[1] * vRight * totalMass * alignRate * 0.65;
  fz -= b2.right[2] * vRight * totalMass * alignRate * 0.65;

  // Apply acceleration
  state.vel[0] += (fx / totalMass) * dt;
  state.vel[1] += (fy / totalMass) * dt;
  state.vel[2] += (fz / totalMass) * dt;

  // Gentle velocity-to-forward blending to eliminate uncomfortable drift oscillation
  const spd = vec3Length(state.vel);
  if (spd > AIRCRAFT.maxSpeed) {
    const k = AIRCRAFT.maxSpeed / spd;
    state.vel[0] *= k;
    state.vel[1] *= k;
    state.vel[2] *= k;
  }

  // Approximate vertical G-load for instrument readout
  state.gForce = clamp((liftMag / (totalMass * WORLD.gravity)), -1.2, 4.2);

  // Advance world position
  state.pos[0] += state.vel[0] * dt;
  state.pos[1] += state.vel[1] * dt;
  state.pos[2] += state.vel[2] * dt;

  // Keep aircraft inside canyon airspace boundary with gentle soft turnback cushion
  const maxBound = WORLD.halfSize - 220;
  if (Math.abs(state.pos[0]) > maxBound) {
    state.pos[0] = clamp(state.pos[0], -maxBound, maxBound);
    state.vel[0] *= -0.4;
  }
  if (Math.abs(state.pos[2]) > maxBound) {
    state.pos[2] = clamp(state.pos[2], -maxBound, maxBound);
    state.vel[2] *= -0.4;
  }
  if (state.pos[1] > 760) {
    state.pos[1] = 760;
    state.vel[1] = Math.min(0, state.vel[1]);
  }

  // --- Water / Retardant Drop System ---
  const wantsDrop = controls.drop && state.water > 0.01 && !state.onRunway && !state.scooping;
  state.dropping = wantsDrop;
  if (wantsDrop) {
    const vol = Math.min(state.water, AIRCRAFT.dropFlowRate * dt);
    state.water = Math.max(0, state.water - vol);
    events.dropVolume = vol;
    state.dropPulseTimer = 0.25;
  } else {
    state.dropPulseTimer = Math.max(0, state.dropPulseTimer - dt);
  }

  // --- Surface Interaction: Lake Scooping, Runway Touchdown, or Terrain Collision ---
  const terrainY = getTerrainHeight(state.pos[0], state.pos[2]);
  const overLake = isOverWater(state.pos[0], state.pos[2]);
  const onStrip = isOnRunway(state.pos[0], state.pos[2]);
  const bankDeg = Math.abs(state.roll * UNITS.radToDeg);
  const sinkSpeed = -state.vel[1]; // positive downward

  state.scooping = false;
  state.waterSprayIntensity = Math.max(0, state.waterSprayIntensity - dt * 2.8);

  if (overLake && state.pos[1] <= WORLD.waterLevel + AIRCRAFT.scoopMaxAlt) {
    // Check whether pilot is smoothly hydroplaning onto the lake to scoop
    const hullTouchY = WORLD.waterLevel + 1.85;
    if (state.pos[1] <= hullTouchY + 2.8) {
      const safeScoop =
        state.gear < 0.5 &&
        bankDeg <= AIRCRAFT.scoopMaxBankDeg &&
        sinkSpeed <= 5.2 &&
        state.airspeed >= AIRCRAFT.scoopMinSpeed &&
        state.airspeed <= AIRCRAFT.scoopMaxSpeed;

      if (safeScoop) {
        state.scooping = true;
        state.waterSprayIntensity = 1.0;
        if (state.pos[1] < hullTouchY) {
          state.pos[1] = hullTouchY;
          if (state.vel[1] < 0) state.vel[1] = 0;
        }
        // Hydroplane pitch trim & drag stability
        state.roll *= Math.max(0, 1 - dt * 4.2);
        state.pitch = clamp(state.pitch, -0.02, 0.22);
        const before = state.water;
        state.water = Math.min(1.0, state.water + AIRCRAFT.scoopFillRate * dt);
        events.scoopAmount = state.water - before;
      } else if (state.pos[1] <= hullTouchY) {
        // Hard water impact / gear-down water flip
        if (state.gear >= 0.5) {
          triggerCrash(state, 'WATER IMPACT WITH LANDING GEAR DOWN');
          events.justCrashed = true;
        } else if (bankDeg > AIRCRAFT.scoopMaxBankDeg) {
          triggerCrash(state, `WINGTIP WATER STRIKE — BANK ${Math.round(bankDeg)}°`);
          events.justCrashed = true;
        } else if (sinkSpeed > 5.2) {
          triggerCrash(state, `HARD WATER SLAM — SINK RATE ${Math.round(sinkSpeed * UNITS.msToFpm)} FPM`);
          events.justCrashed = true;
        } else {
          // Gentle buoyancy bob if too slow on lake
          state.pos[1] = hullTouchY;
          state.vel[1] = Math.max(0, state.vel[1]);
          state.waterSprayIntensity = 0.45;
        }
      }
    }
  } else if (onStrip && state.pos[1] <= RUNWAY.elevation + 2.65) {
    const wheelTouchY = RUNWAY.elevation + 2.45;
    const wasAirborne = !state.onRunway;
    if (wasAirborne) {
      if (state.gear < 0.5) {
        // Belly landing on tarmac — survivable if gentle, crash if steep
        if (sinkSpeed > 4.2) {
          triggerCrash(state, 'GEAR-UP HARD RUNWAY IMPACT');
          events.justCrashed = true;
        } else {
          state.hull = Math.max(0.25, state.hull - 0.35);
          state.onRunway = true;
          events.touchdownChirp = true;
        }
      } else if (sinkSpeed > 6.2 || bankDeg > 18) {
        const cause = sinkSpeed > 6.2
          ? `HARD TOUCHDOWN — SINK RATE ${Math.round(sinkSpeed * UNITS.msToFpm)} FPM`
          : `WING STRIKE ON LANDING — BANK ${Math.round(bankDeg)}°`;
        triggerCrash(state, cause);
        events.justCrashed = true;
      } else {
        // Clean runway touchdown! Record landing metrics
        state.onRunway = true;
        events.touchdownChirp = true;
        const fpm = Math.max(30, Math.round(sinkSpeed * UNITS.msToFpm));
        const centerlineErr = Math.abs(state.pos[0] - RUNWAY.centerX);
        const hdgDeg = wrapAngleDeg(state.heading * UNITS.radToDeg);
        const errNorth = Math.abs(shortestAngleRad(hdgDeg * UNITS.degToRad, 0) * UNITS.radToDeg);
        const errSouth = Math.abs(shortestAngleRad(hdgDeg * UNITS.degToRad, Math.PI) * UNITS.radToDeg);
        const alignErr = Math.min(errNorth, errSouth);
        state.touchdownReport = { fpm, centerlineErr, alignErr };
      }
    }

    if (state.onRunway && !state.crashed) {
      state.pos[1] = wheelTouchY;
      if (state.vel[1] < 0) state.vel[1] = 0;
      state.roll *= Math.max(0, 1 - dt * 8.0);
      state.pitch = clamp(state.pitch * Math.max(0, 1 - dt * 4.5), -0.02, 0.24);

      // Rolling friction + wheel brakes
      const brakeDecel = (state.brakes || state.throttle < 0.18) ? 14.5 : 3.2;
      const horizSpeed = Math.hypot(state.vel[0], state.vel[2]);
      if (horizSpeed > 0.2) {
        const nextSpeed = Math.max(0, horizSpeed - brakeDecel * dt);
        const ratio = nextSpeed / horizSpeed;
        state.vel[0] *= ratio;
        state.vel[2] *= ratio;
      }

      // Take off again if pilot advances throttle and pulls back above rotation speed
      if (state.throttle > 0.65 && horizSpeed > 34 && state.pitch > 0.08) {
        state.onRunway = false;
        state.landed = false;
      }

      // Full stop / rollout completion triggers servicing + sortie landing grade
      if (horizSpeed < 13.5 && !state.landed && state.touchdownReport) {
        state.landed = true;
        state.fuel = 1.0;
        state.hull = Math.min(1.0, state.hull + 0.35);
        state.landingGrade = gradeTouchdown(state.touchdownReport, state.gear >= 0.5);
        events.justLanded = true;
      }
    }
  } else {
    state.onRunway = false;
    if (state.pos[1] <= terrainY + 2.2) {
      const reason = state.stalling
        ? 'STALL IMPACT ON CANYON SLOPE'
        : 'TERRAIN COLLISION — WATCH CANYON RIDGE CLEARANCE';
      triggerCrash(state, reason);
      events.justCrashed = true;
    }
  }

  return events;
}

function triggerCrash(state, reason) {
  state.crashed = true;
  state.hull = 0;
  state.crashReason = reason;
  state.vel[1] = 0;
  state.dropping = false;
  state.scooping = false;
}

function gradeTouchdown(report, gearDown) {
  let score = 100;
  if (!gearDown) score -= 35;
  score -= clamp((report.fpm - 180) * 0.08, 0, 32);
  score -= clamp((report.centerlineErr - 3) * 1.6, 0, 26);
  score -= clamp((report.alignErr - 4) * 1.8, 0, 22);
  const grade = score >= 88 ? 'S' : score >= 74 ? 'A' : score >= 58 ? 'B' : 'C';
  return {
    grade,
    score: Math.round(clamp(score, 20, 100)),
    fpm: report.fpm,
    centerlineErr: Number(report.centerlineErr.toFixed(1)),
    alignErr: Number(report.alignErr.toFixed(1)),
  };
}
