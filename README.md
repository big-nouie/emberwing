# emberwing

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/big-nouie/emberwing/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/big-nouie/emberwing/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**EmberWing** is a 100% offline 3D WebGL2 aerial wildfire water-bomber flight simulator. Pilot the high-visibility yellow-and-red **EW-415** twin-turboprop amphibian across an alpine canyon from vivid golden hour into blue-hour twilight: skim Emerald Lake to hydroplane-scoop 6,100 L of water/retardant, fly wind-compensated drop passes through wildfire thermals to extinguish spreading ridge fires, and return along a lit 4-box PAPI glideslope corridor to land on Mountain Runway 36 across six escalating sorties.

## Features

- **6-DOF Aerodynamic Flight Model (`src/sim/`):** Decoupled 60 Hz fixed-timestep simulation covering lift/drag polar, angle-of-attack stall recovery, G-load, Fowler flaps, retractable landing gear, dynamic 6,100 kg water payload mass with live stall-speed (`VS0`) penalty, crosswind drift, wildfire thermal updraft/heat hazards, and `S/A/B/C` touchdown grading.
- **Iconic Alpine Canyon World (`src/world/`):** Golden-hour and blue-hour twilight atmospheric scattering sky with sunlit cloud bands, multi-octave fractured granite cliffs, 2,150 clustered 3D alpine pines, turquoise Fresnel lake reflections with shoreline foam, dynamic aircraft contact shadows, and three focal landmarks — **Pinehaven Lakeside Timber Village & Wooden Pier**, **Emerald Gorge Red Steel Suspension Bridge**, and **Eagle Bluff Fire Lookout Tower**.
- **6 Escalating Firefighting Sorties (`src/missions/`):** *Pine Ridge Containment*, *Pinehaven Town Defense*, *Crosswind Gorge Scoop*, *Canyon Thermal Storm*, *Bridge Smoke Corridor*, and *Twilight PAPI Emergency Return* — complete with ATC/Ops radio callouts, dynamic drop/scoop/glideslope guidance rings, and post-landing service telemetry.
- **Dual Cameras & Lit Flight Instruments (`src/cockpit/`):** Switch anytime (`C`) between a dynamic chase camera (vector HUD tapes, canyon tactical minimap, and backlit bottom mini-instrument strip with artificial horizon, RPM, payload mass, fuel, hull, and thermal heat) and a first-person lit cockpit featuring canopy struts, collimated HUD glass combiner with live AOA & G-load, spinning outboard propellers, and 5 beveled backlit analog dials.
- **Zero-Dependency Static WebGL2 & Procedural Web Audio:** Pure GLSL ES 3.00 shaders and synthesized twin-turboprop engine, wind, water-skim, retardant-burst, and stall audio — zero external URLs, zero build steps, zero `eval` or service workers.

## Controls

| Key / Input | Action |
| --- | --- |
| `W` / `S` or `↑` / `↓` | Pitch nose down / pull nose up (or left-click drag mouse yoke) |
| `A` / `D` or `←` / `→` | Bank / roll left & right |
| `Q` / `E` | Rudder yaw left / right (crosswind crabbing & centerline alignment) |
| `Shift` / `Ctrl` or Mouse Wheel | Increase / decrease twin-turboprop throttle |
| `Space` or Right-Click | Release aerial water / retardant salvo |
| `C` | Toggle Dynamic Chase Camera / First-Person Lit Cockpit |
| `F` | Toggle Fowler Landing Flaps (`UP` / `LAND`) |
| `G` | Toggle Retractable Amphibious Landing Gear (`UP` / `DOWN`) |
| `B` | Hold Wheel Brakes on runway rollout |
| `R` / `N` / `1–6` | Restart sortie / Next sortie / Jump directly to Sortie 1–6 |
| `M` / `H` | Mute procedural audio / Toggle compact controls strip |

## Run it

```sh
node serve.ts
```

Then open `http://127.0.0.1:8080` in a desktop browser (Node.js 22.18+ required; no `npm install` or build step needed). To generate the bounty hand-in dossier locally:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=n8rer3ym&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
