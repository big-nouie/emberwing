# emberwing

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/big-nouie/emberwing/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/big-nouie/emberwing/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**EmberWing** is a 100% offline 3D WebGL2 aerial wildfire water-bomber flight simulator. Pilot the high-visibility yellow-and-red **EW-415** twin-turboprop amphibian across a golden-hour alpine canyon: skim Emerald Lake to scoop 6,100 L of water/retardant, fly wind-compensated drop passes through wildfire thermals to extinguish spreading ridge fires, and return along a 4-light PAPI glideslope corridor to land on Mountain Runway 36 across four escalating sorties.

## Features

- **6-DOF Aerodynamic Flight Model:** Lift, induced/parasitic drag, angle-of-attack stall recovery, Fowler flaps, retractable landing gear, dynamic 6,100 kg water payload weight, crosswind drift, and wildfire thermal updraft turbulence.
- **Complete 4-Phase Firefighting Sorties:** Drop crimson-white retardant curtains over active fire fronts (*Pine Ridge Containment*, *Crosswind Canyon*, *Timberline Inferno*, *Ember Storm*), refill cleanly by hydroplaning on Emerald Lake (gear up, low sink rate), and earn an `S/A/B/C` touchdown grade on Runway 36.
- **Dual Cameras & Lit Cockpit Instruments:** Switch anytime (`C`) between a dynamic spring-damped chase camera with high-contrast vector HUD + canyon tactical minimap and a first-person lit cockpit featuring canopy struts, collimated HUD glass combiner, spinning outboard propellers, and 5 backlit analog dials (ASI, Artificial Horizon, Altimeter, HSI Compass, VSI) plus systems & annunciator bays.
- **Zero-Dependency Static WebGL2 & Procedural Web Audio:** Pure GLSL ES 3.00 shaders (golden-hour scattering sky, dynamic fire-lit terrain, instanced pine forest, Fresnel lake reflections, soft billboard flames/smoke/spray) and synthesized twin-turboprop engine, wind, water-skim, retardant-burst, and stall audio.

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
| `R` / `N` / `1–4` | Restart sortie / Next sortie / Jump to Sortie 1–4 |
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
