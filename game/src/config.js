// World layout, aircraft aerodynamic parameters, visual palette, and escalating sortie presets
// for EmberWing, an original 3D WebGL2 aerial wildfire water-bomber flight simulator.

export const WORLD = {
  size: 4600,
  halfSize: 2300,
  gridRes: 192,
  waterLevel: 0,
  gravity: 9.81,
  simStep: 1 / 60,
  sunDir: [-0.36, 0.25, -0.90],
  sunColor: [1.0, 0.80, 0.46],
  skyZenith: [0.08, 0.22, 0.48],
  skyHorizon: [1.0, 0.60, 0.30],
  fogColor: [0.88, 0.56, 0.36],
};

/** Mountain airstrip mesa overlooking the southern bend of the canyon lake (Runway 36 / 18). */
export const RUNWAY = {
  centerX: 520,
  centerZ: 740,
  elevation: 44,
  length: 560,
  width: 44,
  headingDeg: 0, // Approaches fly North (-Z) toward threshold at z = centerZ + length/2
  thresholdZ: 740 + 280,
  farEndZ: 740 - 280,
  papiZ: 740 + 185,
  papiX: 520 - 30,
  glideslopeDeg: 4.5,
  approachDistance: 1350,
};

/** Aerodynamic and operational limits of the EW-415 twin-turboprop amphibious water-bomber. */
export const AIRCRAFT = {
  emptyMass: 12800,       // kg
  maxWaterMass: 6100,     // kg (6,100 L retardant/water load)
  maxFuelMass: 2400,      // kg
  wingArea: 100,          // m^2
  maxThrust: 66000,       // N combined twin turboprops
  cruiseSpeed: 68,        // m/s (~132 kts)
  stallSpeedClean: 35,    // m/s (~68 kts)
  stallSpeedFlaps: 27,    // m/s (~52 kts)
  maxSpeed: 112,          // m/s (~218 kts)
  rollRate: 1.55,         // rad/s
  pitchRate: 1.05,        // rad/s
  yawRate: 0.58,          // rad/s
  scoopMaxAlt: 9.5,       // m above lake surface
  scoopMinSpeed: 26,      // m/s (~50 kts)
  scoopMaxSpeed: 68,      // m/s (~132 kts)
  scoopMaxBankDeg: 18,
  scoopFillRate: 0.24,    // tank fraction per second
  dropFlowRate: 0.42,     // tank fraction per second while releasing
  fuelBurnIdle: 0.00055,  // fraction per second
  fuelBurnFull: 0.0022,   // fraction per second
};

/** Unit conversion helpers for authentic aviation instrumentation. */
export const UNITS = {
  msToKnots: 1.94384,
  mToFeet: 3.28084,
  msToFpm: 196.8504,
  radToDeg: 180 / Math.PI,
  degToRad: Math.PI / 180,
};

/**
 * Four escalating wildfire suppression sorties across Alpine Canyon.
 * Each sortie defines wind vector (m/s), starting fuel, fire sectors along canyon ridges,
 * and drop-corridor approach bearings.
 */
export const SORTIES = [
  {
    id: 1,
    code: 'SORTIE 01',
    name: 'Pine Ridge Containment',
    brief: 'Suppress ridge wildfire fronts above Emerald Lake, then land Runway 36.',
    windX: 3.2,
    windZ: -1.8,
    startFuel: 1.0,
    startWater: 1.0,
    spreadRate: 0.0055,
    spawn: { x: -240, y: 145, z: 320, headingDeg: 18, speed: 66 },
    fires: [
      { id: 'A', name: 'PINE RIDGE', x: -340, z: -470, radius: 135, cells: 11, ringHeadingDeg: 350 },
      { id: 'B', name: 'CEDAR SPUR', x: 355, z: -610, radius: 130, cells: 10, ringHeadingDeg: 25 },
    ],
  },
  {
    id: 2,
    code: 'SORTIE 02',
    name: 'Crosswind Canyon',
    brief: 'Strong canyon crosswind. Lead your retardant drops upwind and watch glideslope drift.',
    windX: 8.6,
    windZ: 2.4,
    startFuel: 0.92,
    startWater: 0.85,
    spreadRate: 0.0075,
    spawn: { x: -160, y: 165, z: 540, headingDeg: 10, speed: 68 },
    fires: [
      { id: 'A', name: 'WEST OVERLOOK', x: -460, z: -180, radius: 130, cells: 11, ringHeadingDeg: 335 },
      { id: 'B', name: 'PINE RIDGE', x: -290, z: -560, radius: 140, cells: 12, ringHeadingDeg: 15 },
      { id: 'C', name: 'NORTH GORGE', x: 310, z: -760, radius: 135, cells: 11, ringHeadingDeg: 40 },
    ],
  },
  {
    id: 3,
    code: 'SORTIE 03',
    name: 'Timberline Inferno',
    brief: 'Severe thermal updrafts and tight fuel budget. Refill smoothly on Emerald Lake.',
    windX: -7.5,
    windZ: -5.2,
    startFuel: 0.78,
    startWater: 0.60,
    spreadRate: 0.0095,
    spawn: { x: 120, y: 150, z: 480, headingDeg: 345, speed: 66 },
    fires: [
      { id: 'A', name: 'EAGLE BENCH', x: -490, z: -310, radius: 135, cells: 12, ringHeadingDeg: 320 },
      { id: 'B', name: 'REDWOOD CREST', x: -240, z: -720, radius: 145, cells: 12, ringHeadingDeg: 10 },
      { id: 'C', name: 'GRANITE SADDLE', x: 390, z: -420, radius: 135, cells: 12, ringHeadingDeg: 35 },
      { id: 'D', name: 'SOUTH RIDGE', x: -370, z: 180, radius: 125, cells: 10, ringHeadingDeg: 210 },
    ],
  },
  {
    id: 4,
    code: 'SORTIE 04',
    name: 'Ember Storm',
    brief: 'Gale crosswinds and five active fronts closing on the mountain airstrip.',
    windX: 11.4,
    windZ: -4.8,
    startFuel: 0.82,
    startWater: 1.0,
    spreadRate: 0.0115,
    spawn: { x: -80, y: 185, z: 620, headingDeg: 5, speed: 70 },
    fires: [
      { id: 'A', name: 'AIRSTRIP FLANK', x: 260, z: 240, radius: 120, cells: 10, ringHeadingDeg: 30 },
      { id: 'B', name: 'WEST OVERLOOK', x: -470, z: -210, radius: 135, cells: 12, ringHeadingDeg: 335 },
      { id: 'C', name: 'PINE RIDGE', x: -310, z: -600, radius: 145, cells: 12, ringHeadingDeg: 0 },
      { id: 'D', name: 'CEDAR SPUR', x: 375, z: -590, radius: 140, cells: 12, ringHeadingDeg: 25 },
      { id: 'E', name: 'HIGH SADDLE', x: 50, z: -980, radius: 150, cells: 13, ringHeadingDeg: 355 },
    ],
  },
];

export const COLORS = {
  hudPrimary: '#76ffb4',
  hudAmber: '#ffbe4f',
  hudCyan: '#5ee6ff',
  hudDanger: '#ff524f',
  hudWhite: '#f5f8ff',
  hudDim: 'rgba(118, 255, 180, 0.45)',
  panelBg: 'rgba(10, 16, 24, 0.56)',
  panelBorder: 'rgba(128, 232, 194, 0.38)',
};
