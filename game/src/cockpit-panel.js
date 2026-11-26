// First-person lit cockpit canopy frame, collimated HUD glass combiner, and brushed-metal
// backlit aviation instruments (ASI, Artificial Horizon, Altimeter, HSI, VSI, Engine/Tank/PAPI).
// Designed to look flown rather than drawn with beveled bezels, warm night/dusk glow, and glass glint.

import { COLORS, UNITS } from './config.js';
import { clamp, wrapAngleDeg } from './math3d.js';

function drawBezel(ctx, cx, cy, r) {
  ctx.save();
  // Outer machined aluminum shadow & metallic rim
  const outer = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  outer.addColorStop(0, '#3a424e');
  outer.addColorStop(0.5, '#1a2028');
  outer.addColorStop(1, '#0b0e13');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fill();

  // Corner mounting screws
  const sc = r * 0.84;
  ctx.fillStyle = '#535e6d';
  for (const [sx, sy] of [[-sc, -sc], [sc, -sc], [-sc, sc], [sc, sc]]) {
    ctx.beginPath();
    ctx.arc(cx + sx, cy + sy, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep lit instrument dial face
  const face = ctx.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r);
  face.addColorStop(0, '#17202b');
  face.addColorStop(0.75, '#0d131a');
  face.addColorStop(1, '#080b10');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Warm instrument edge backlighting ring
  ctx.strokeStyle = 'rgba(255, 186, 86, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawGlassGlare(ctx, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const glare = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.3, cy + r * 0.2);
  glare.addColorStop(0, 'rgba(255, 224, 178, 0.16)');
  glare.addColorStop(0.45, 'rgba(255, 255, 255, 0.03)');
  glare.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glare;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 1.15);
  ctx.restore();
}

function drawAirspeedDial(ctx, cx, cy, r, knots) {
  drawBezel(ctx, cx, cy, r);
  ctx.save();
  const minKts = 40;
  const maxKts = 220;
  const startA = -Math.PI * 1.25;
  const sweep = Math.PI * 1.65;
  const angleOf = (k) => startA + clamp((k - minKts) / (maxKts - minKts), 0, 1.04) * sweep;

  // Aviation speed arcs (white flap range, green cruise, amber caution, red Vne)
  const arcs = [
    [50, 95, '#d6eeff', 3.5],
    [68, 165, '#46e288', 4.0],
    [165, 200, '#ffba42', 4.0],
    [200, 220, '#ff4848', 4.5],
  ];
  for (const [a, b, col, lw] of arcs) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.84, angleOf(a), angleOf(b));
    ctx.stroke();
  }

  // Ticks and glowing amber-white numbers
  ctx.fillStyle = '#ffe9bd';
  ctx.font = `700 ${Math.round(r * 0.20)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let k = 40; k <= 220; k += 20) {
    const a = angleOf(k);
    const major = k % 40 === 0;
    ctx.strokeStyle = major ? '#fff0cf' : 'rgba(255,233,189,0.55)';
    ctx.lineWidth = major ? 2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * (major ? 0.70 : 0.76), cy + Math.sin(a) * r * (major ? 0.70 : 0.76));
    ctx.lineTo(cx + Math.cos(a) * r * 0.89, cy + Math.sin(a) * r * 0.89);
    ctx.stroke();
    if (major) {
      ctx.fillText(String(k), cx + Math.cos(a) * r * 0.54, cy + Math.sin(a) * r * 0.54);
    }
  }

  ctx.fillStyle = '#8cb4c9';
  ctx.font = `700 ${Math.round(r * 0.16)}px "Segoe UI", sans-serif`;
  ctx.fillText('KNOTS', cx, cy - r * 0.24);

  // Digital inset readout
  ctx.fillStyle = '#05080d';
  ctx.fillRect(cx - r * 0.34, cy + r * 0.32, r * 0.68, r * 0.28);
  ctx.strokeStyle = '#ffbe4f';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - r * 0.34, cy + r * 0.32, r * 0.68, r * 0.28);
  ctx.fillStyle = '#7effbc';
  ctx.font = `700 ${Math.round(r * 0.23)}px monospace`;
  ctx.fillText(String(Math.round(knots)).padStart(3, '0'), cx, cy + r * 0.465);

  // Glowing pointer needle
  const na = angleOf(knots);
  ctx.strokeStyle = '#ff8b3d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.80, cy + Math.sin(na) * r * 0.80);
  ctx.stroke();
  ctx.fillStyle = '#cfd8e4';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawGlassGlare(ctx, cx, cy, r);
}

function drawAttitudeDial(ctx, cx, cy, r, pitchRad, rollRad) {
  drawBezel(ctx, cx, cy, r);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
  ctx.clip();

  ctx.translate(cx, cy);
  ctx.rotate(-rollRad);
  const pitchOffset = clamp(pitchRad * UNITS.radToDeg, -32, 32) * (r / 26);

  // Sky half (rich aviation blue) & Earth half (warm canyon umber)
  const skyGrad = ctx.createLinearGradient(0, -r * 1.6 + pitchOffset, 0, pitchOffset);
  skyGrad.addColorStop(0, '#134e8c');
  skyGrad.addColorStop(1, '#3996d8');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-r * 1.8, -r * 2.2 + pitchOffset, r * 3.6, r * 2.2);

  const gndGrad = ctx.createLinearGradient(0, pitchOffset, 0, r * 1.8 + pitchOffset);
  gndGrad.addColorStop(0, '#8d5324');
  gndGrad.addColorStop(1, '#3e210e');
  ctx.fillStyle = gndGrad;
  ctx.fillRect(-r * 1.8, pitchOffset, r * 3.6, r * 2.2);

  // Crisp horizon line & pitch ladder bars
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.5, pitchOffset);
  ctx.lineTo(r * 1.5, pitchOffset);
  ctx.stroke();

  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  for (const deg of [-20, -10, -5, 5, 10, 20]) {
    const py = pitchOffset - deg * (r / 26);
    const hw = Math.abs(deg) % 10 === 0 ? r * 0.34 : r * 0.18;
    ctx.beginPath();
    ctx.moveTo(-hw, py);
    ctx.lineTo(hw, py);
    ctx.stroke();
  }
  ctx.restore();

  // Fixed bank ticks along upper rim
  ctx.save();
  ctx.translate(cx, cy);
  for (const deg of [-45, -30, -20, -10, 0, 10, 20, 30, 45]) {
    const a = -Math.PI * 0.5 + deg * UNITS.degToRad;
    ctx.strokeStyle = deg === 0 ? '#ffae3b' : '#eef4ff';
    ctx.lineWidth = deg === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.80, Math.sin(a) * r * 0.80);
    ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
    ctx.stroke();
  }

  // Fixed bright orange cockpit miniature aircraft wings
  ctx.strokeStyle = '#ff9224';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-r * 0.44, 0);
  ctx.lineTo(-r * 0.14, 0);
  ctx.lineTo(-r * 0.14, r * 0.10);
  ctx.moveTo(r * 0.44, 0);
  ctx.lineTo(r * 0.14, 0);
  ctx.lineTo(r * 0.14, r * 0.10);
  ctx.stroke();
  ctx.fillStyle = '#ff9224';
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawGlassGlare(ctx, cx, cy, r);
}

function drawAltimeterDial(ctx, cx, cy, r, feet) {
  drawBezel(ctx, cx, cy, r);
  ctx.save();
  ctx.fillStyle = '#ffe9bd';
  ctx.font = `700 ${Math.round(r * 0.21)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI * 0.5 + (i / 10) * Math.PI * 2;
    ctx.strokeStyle = '#fff0cf';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74);
    ctx.lineTo(cx + Math.cos(a) * r * 0.90, cy + Math.sin(a) * r * 0.90);
    ctx.stroke();
    ctx.fillText(String(i), cx + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58);
  }

  ctx.fillStyle = '#8cb4c9';
  ctx.font = `700 ${Math.round(r * 0.15)}px "Segoe UI", sans-serif`;
  ctx.fillText('ALT FT', cx, cy - r * 0.24);

  // Digital altitude drum
  ctx.fillStyle = '#05080d';
  ctx.fillRect(cx - r * 0.38, cy + r * 0.28, r * 0.76, r * 0.28);
  ctx.strokeStyle = '#ffbe4f';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - r * 0.38, cy + r * 0.28, r * 0.76, r * 0.28);
  ctx.fillStyle = '#7effbc';
  ctx.font = `700 ${Math.round(r * 0.22)}px monospace`;
  ctx.fillText(String(Math.max(0, Math.round(feet))).padStart(4, '0'), cx, cy + r * 0.425);

  // 1000-ft broad needle & 100-ft long needle
  const a1000 = -Math.PI * 0.5 + ((feet / 10000) % 1) * Math.PI * 2;
  const a100 = -Math.PI * 0.5 + ((feet / 1000) % 1) * Math.PI * 2;

  ctx.strokeStyle = '#d4e2f4';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a1000) * r * 0.50, cy + Math.sin(a1000) * r * 0.50);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a100) * r * 0.18, cy - Math.sin(a100) * r * 0.18);
  ctx.lineTo(cx + Math.cos(a100) * r * 0.82, cy + Math.sin(a100) * r * 0.82);
  ctx.stroke();

  ctx.fillStyle = '#cfd8e4';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawGlassGlare(ctx, cx, cy, r);
}

function drawHsiCompassDial(ctx, cx, cy, r, headingDeg, bearingDeg, bugColor) {
  drawBezel(ctx, cx, cy, r);
  ctx.save();
  ctx.translate(cx, cy);

  // Rotating compass card
  ctx.save();
  ctx.rotate(-headingDeg * UNITS.degToRad);
  const labels = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  ctx.font = `700 ${Math.round(r * 0.20)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 15) {
    const a = -Math.PI * 0.5 + d * UNITS.degToRad;
    const isCard = d % 90 === 0;
    const isMajor = d % 30 === 0;
    ctx.strokeStyle = isCard ? '#ffbe4f' : 'rgba(255,240,210,0.65)';
    ctx.lineWidth = isMajor ? 1.8 : 1.0;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * (isMajor ? 0.72 : 0.80), Math.sin(a) * r * (isMajor ? 0.72 : 0.80));
    ctx.lineTo(Math.cos(a) * r * 0.90, Math.sin(a) * r * 0.90);
    ctx.stroke();
    if (isCard) {
      ctx.fillStyle = d === 0 ? '#ff6a4f' : '#ffe9bd';
      ctx.fillText(labels[d], Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56);
    }
  }

  // Active target / runway bearing pointer arrow
  if (bearingDeg !== null) {
    const ba = -Math.PI * 0.5 + bearingDeg * UNITS.degToRad;
    ctx.strokeStyle = bugColor;
    ctx.fillStyle = bugColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ba) * -r * 0.45, Math.sin(ba) * -r * 0.45);
    ctx.lineTo(Math.cos(ba) * r * 0.76, Math.sin(ba) * r * 0.76);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(Math.cos(ba) * r * 0.84, Math.sin(ba) * r * 0.84, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Fixed miniature aircraft silhouette at center + top lubber triangle
  ctx.fillStyle = '#ffaa32';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.95);
  ctx.lineTo(-5, -r * 0.80);
  ctx.lineTo(5, -r * 0.80);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#ffca4d';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.24);
  ctx.lineTo(0, r * 0.24);
  ctx.moveTo(-r * 0.26, 0);
  ctx.lineTo(r * 0.26, 0);
  ctx.moveTo(-r * 0.11, r * 0.18);
  ctx.lineTo(r * 0.11, r * 0.18);
  ctx.stroke();
  ctx.restore();
  drawGlassGlare(ctx, cx, cy, r);
}

function drawVsiDial(ctx, cx, cy, r, fpm) {
  drawBezel(ctx, cx, cy, r);
  ctx.save();
  ctx.fillStyle = '#8cb4c9';
  ctx.font = `700 ${Math.round(r * 0.16)}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VSI', cx + r * 0.18, cy - r * 0.18);
  ctx.fillText('FPM', cx + r * 0.18, cy + r * 0.18);

  const clamped = clamp(fpm / 2000, -1, 1);
  // Zero sits at 9 o'clock (PI), +2000 at ~1:30, -2000 at ~4:30
  for (const val of [-2, -1, 0, 1, 2]) {
    const a = Math.PI + (val / 2) * (Math.PI * 0.78);
    ctx.strokeStyle = '#fff0cf';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72);
    ctx.lineTo(cx + Math.cos(a) * r * 0.90, cy + Math.sin(a) * r * 0.90);
    ctx.stroke();
    ctx.fillStyle = '#ffe9bd';
    ctx.font = `700 ${Math.round(r * 0.20)}px "Segoe UI", sans-serif`;
    ctx.fillText(String(Math.abs(val)), cx + Math.cos(a) * r * 0.56, cy + Math.sin(a) * r * 0.56);
  }

  const na = Math.PI + clamped * (Math.PI * 0.78);
  ctx.strokeStyle = clamped < -0.55 ? '#ff544f' : '#7effbc';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * r * 0.80, cy + Math.sin(na) * r * 0.80);
  ctx.stroke();
  ctx.fillStyle = '#cfd8e4';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawGlassGlare(ctx, cx, cy, r);
}

/**
 * Draws the complete first-person EW-415 canopy structure, collimated HUD glass combiner,
 * and lit cockpit instrument dashboard.
 */
export function drawCockpitOverlay(ctx, width, height, flight, mission, papi) {
  ctx.save();

  const dashTop = height * 0.70;
  const cx = width * 0.5;

  // 1. Structural Overhead Canopy Frame & Slanted A-Pillar Windshield Struts
  ctx.fillStyle = '#12161e';
  ctx.strokeStyle = '#2d3746';
  ctx.lineWidth = 2;

  // Overhead canopy header bow
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, height * 0.085);
  ctx.quadraticCurveTo(cx, height * 0.032, 0, height * 0.085);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Left & right angled structural windshield pillars
  const pillarW = Math.max(24, width * 0.024);
  const drawPillar = (topX, botX) => {
    ctx.beginPath();
    ctx.moveTo(topX - pillarW * 0.5, height * 0.04);
    ctx.lineTo(topX + pillarW * 0.5, height * 0.04);
    ctx.lineTo(botX + pillarW * 0.72, dashTop + 26);
    ctx.lineTo(botX - pillarW * 0.72, dashTop + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  drawPillar(width * 0.21, width * 0.11);
  drawPillar(width * 0.79, width * 0.89);

  // Overhead magnetic standby compass & warning housing at center brow
  ctx.fillStyle = '#171d27';
  ctx.fillRect(cx - 54, 4, 108, 30);
  ctx.strokeStyle = '#3a4657';
  ctx.strokeRect(cx - 54, 4, 108, 30);
  const hdgDeg = wrapAngleDeg(flight.heading * UNITS.radToDeg);
  ctx.fillStyle = '#ffbe4f';
  ctx.font = '700 15px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`MAG ${String(Math.round(hdgDeg)).padStart(3, '0')}°`, cx, 19);

  // 2. Collimated Glowing HUD Glass Combiner right above the glare-shield
  const hudW = Math.min(430, width * 0.35);
  const hudH = Math.min(280, height * 0.39);
  const hudX = cx - hudW * 0.5;
  const hudY = dashTop - hudH - 12;

  ctx.save();
  // Subtle green-tinted semi-transparent combiner glass pane
  const glass = ctx.createLinearGradient(hudX, hudY, hudX, hudY + hudH);
  glass.addColorStop(0, 'rgba(22, 68, 52, 0.18)');
  glass.addColorStop(1, 'rgba(18, 54, 42, 0.26)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.roundRect(hudX, hudY, hudW, hudH, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 255, 192, 0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Combiner mounting brackets down to glare shield
  ctx.fillStyle = '#1c232e';
  ctx.fillRect(hudX + 26, hudY + hudH, 14, 18);
  ctx.fillRect(hudX + hudW - 40, hudY + hudH, 14, 18);

  // Clip glowing vector symbology inside HUD combiner glass
  ctx.beginPath();
  ctx.roundRect(hudX + 4, hudY + 4, hudW - 8, hudH - 8, 12);
  ctx.clip();

  const hCx = cx;
  const hCy = hudY + hudH * 0.54;
  const pxPerDeg = 5.0;

  // Pitch ladder & artificial horizon clipped strictly below top HDG readout and above bottom waypoint cue
  ctx.save();
  ctx.beginPath();
  ctx.rect(hudX + 8, hudY + 36, hudW - 16, hudH - 68);
  ctx.clip();
  ctx.translate(hCx, hCy);
  ctx.rotate(-flight.roll);
  const pShift = flight.pitch * UNITS.radToDeg * pxPerDeg;

  ctx.strokeStyle = COLORS.hudPrimary;
  ctx.fillStyle = COLORS.hudPrimary;
  ctx.shadowColor = 'rgba(84, 255, 168, 0.75)';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 2.1;

  // Horizon reference line with center gap
  ctx.beginPath();
  ctx.moveTo(-115, pShift);
  ctx.lineTo(-26, pShift);
  ctx.moveTo(26, pShift);
  ctx.lineTo(115, pShift);
  ctx.stroke();

  ctx.font = '700 12px monospace';
  ctx.textBaseline = 'middle';
  for (const deg of [-20, -10, -5, 5, 10, 20]) {
    const py = pShift - deg * pxPerDeg;
    const w = Math.abs(deg) % 10 === 0 ? 50 : 28;
    ctx.setLineDash(deg < 0 ? [6, 4] : []);
    ctx.beginPath();
    ctx.moveTo(-w, py);
    ctx.lineTo(-18, py);
    ctx.moveTo(18, py);
    ctx.lineTo(w, py);
    ctx.stroke();
    ctx.setLineDash([]);
    if (Math.abs(deg) % 10 === 0) {
      ctx.textAlign = 'right';
      ctx.fillText(String(deg), -w - 6, py);
      ctx.textAlign = 'left';
      ctx.fillText(String(deg), w + 6, py);
    }
  }
  ctx.restore();

  // Fixed boresight / flight-path velocity vector symbol
  ctx.save();
  ctx.strokeStyle = COLORS.hudPrimary;
  ctx.shadowColor = 'rgba(84, 255, 168, 0.85)';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(hCx, hCy, 8, 0, Math.PI * 2);
  ctx.moveTo(hCx - 24, hCy);
  ctx.lineTo(hCx - 8, hCy);
  ctx.moveTo(hCx + 8, hCy);
  ctx.lineTo(hCx + 24, hCy);
  ctx.moveTo(hCx, hCy - 8);
  ctx.lineTo(hCx, hCy - 18);
  ctx.stroke();

  // Combiner top heading bar + side SPD & ALT glowing boxes
  const knots = flight.airspeed * UNITS.msToKnots;
  const altFt = Math.max(0, flight.pos[1] * UNITS.mToFeet);
  ctx.fillStyle = COLORS.hudPrimary;
  ctx.font = '700 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`HDG ${String(Math.round(hdgDeg)).padStart(3, '0')}°`, hCx, hudY + 22);

  ctx.textAlign = 'left';
  ctx.fillText(`SPD ${Math.round(knots)} KT`, hudX + 14, hCy - 12);
  ctx.font = '700 13px monospace';
  ctx.fillText(`AOA ${flight.aoaDeg.toFixed(1)}°`, hudX + 14, hCy + 10);

  ctx.textAlign = 'right';
  ctx.font = '700 16px monospace';
  ctx.fillText(`ALT ${Math.round(altFt)} FT`, hudX + hudW - 14, hCy - 12);
  ctx.font = '700 13px monospace';
  ctx.fillText(`AGL ${Math.round(flight.altitudeAgl * UNITS.mToFeet)} FT`, hudX + hudW - 14, hCy + 10);

  // Active mission cue inside lower HUD combiner
  const wp = mission.getWaypoint();
  if (wp) {
    ctx.textAlign = 'center';
    ctx.fillStyle = wp.hudColor;
    ctx.font = '700 13px monospace';
    ctx.fillText(wp.shortLabel, hCx, hudY + hudH - 18);
  }
  ctx.restore();
  ctx.restore();

  // 3. Sculpted Glare-Shield Coaming & Lit Instrument Panel Housing
  const dashGrad = ctx.createLinearGradient(0, dashTop - 10, 0, height);
  dashGrad.addColorStop(0, '#2a313c');
  dashGrad.addColorStop(0.06, '#151a22');
  dashGrad.addColorStop(0.35, '#11161d');
  dashGrad.addColorStop(1, '#090c11');
  ctx.fillStyle = dashGrad;
  ctx.beginPath();
  ctx.moveTo(0, dashTop + 22);
  ctx.lineTo(width * 0.14, dashTop);
  ctx.lineTo(width * 0.86, dashTop);
  ctx.lineTo(width, dashTop + 22);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Warm sunset rim reflection along the top coaming edge
  ctx.strokeStyle = 'rgba(255, 190, 118, 0.32)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, dashTop + 22);
  ctx.lineTo(width * 0.14, dashTop);
  ctx.lineTo(width * 0.86, dashTop);
  ctx.lineTo(width, dashTop + 22);
  ctx.stroke();

  // 4. Primary Flight Instruments Row (5 lit circular analog dials + Tank/Engine/Annunciator bays)
  const panelH = height - dashTop;
  const r = clamp(Math.min(panelH * 0.37, width * 0.056), 44, 76);
  const dialY = dashTop + panelH * 0.56;
  const spacing = r * 2.32;

  let bearingDeg = null;
  if (wp) {
    bearingDeg = wrapAngleDeg(Math.atan2(wp.pos[0] - flight.pos[0], -(wp.pos[2] - flight.pos[2])) * UNITS.radToDeg);
  }

  const vFpm = flight.verticalSpeed * UNITS.msToFpm;

  drawAirspeedDial(ctx, cx - spacing * 1.5, dialY, r, knots);
  drawAttitudeDial(ctx, cx - spacing * 0.5, dialY, r * 1.08, flight.pitch, flight.roll);
  drawAltimeterDial(ctx, cx + spacing * 0.5, dialY, r, altFt);
  drawHsiCompassDial(ctx, cx + spacing * 1.5, dialY, r, hdgDeg, bearingDeg, wp ? wp.hudColor : '#ffbe4f');
  drawVsiDial(ctx, cx - spacing * 2.5, dialY + 6, r * 0.86, vFpm);

  // 5. Right Avionics Bay: Retardant Tank Bar, Twin Engine RPM, Fuel, Gear 3-Green & PAPI
  const bayX = cx + spacing * 2.08;
  const bayW = Math.min(width - bayX - 18, 224);
  if (bayW > 110) {
    const bayY = dashTop + 22;
    const bayH = panelH - 34;
    ctx.fillStyle = '#0a0f16';
    ctx.fillRect(bayX, bayY, bayW, bayH);
    ctx.strokeStyle = 'rgba(255, 190, 96, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bayX, bayY, bayW, bayH);

    // Header
    ctx.fillStyle = '#ffbe4f';
    ctx.font = '700 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('EW-415 SYSTEMS', bayX + 10, bayY + 18);

    const drawMeter = (label, frac, yPos, barColor, valText) => {
      ctx.fillStyle = '#9bb2c9';
      ctx.font = '700 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, bayX + 10, yPos);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#eff6ff';
      ctx.fillText(valText, bayX + bayW - 10, yPos);
      const bx = bayX + 10;
      const bw = bayW - 20;
      ctx.fillStyle = '#1b2430';
      ctx.fillRect(bx, yPos + 5, bw, 9);
      ctx.fillStyle = barColor;
      ctx.fillRect(bx, yPos + 5, bw * clamp(frac, 0, 1), 9);
    };

    const tankCol = flight.dropping ? '#ff5448' : '#3ee6ff';
    drawMeter('TANK', flight.water, bayY + 38, tankCol, `${Math.round(flight.water * 100)}%`);
    drawMeter('RPM', flight.rpm, bayY + 64, '#76ffb4', `${Math.round(flight.rpm * 100)}%`);
    drawMeter('FUEL', flight.fuel, bayY + 90, flight.fuel < 0.22 ? '#ff524f' : '#ffbe4f', `${Math.round(flight.fuel * 100)}%`);
    drawMeter('HULL', flight.hull, bayY + 116, flight.hull < 0.4 ? '#ff524f' : '#6ef29e', `${Math.round(flight.hull * 100)}%`);

    // 3-Green Landing Gear LEDs + Flaps Pill
    const ledY = bayY + bayH - 18;
    const gearOn = flight.gearPos > 0.85;
    ctx.fillStyle = '#9bb2c9';
    ctx.font = '700 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('GEAR', bayX + 10, ledY);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = gearOn ? '#46ff88' : '#3a424e';
      ctx.beginPath();
      ctx.arc(bayX + 54 + i * 14, ledY - 3, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = flight.flaps > 0.5 ? '#ffbe4f' : '#78899c';
    ctx.fillText(flight.flaps > 0.5 ? 'FLAPS LAND' : 'FLAPS UP', bayX + bayW - 10, ledY);
  }

  // 6. Lit Glare-Shield Annunciator Strip (above Attitude / Altimeter)
  const annY = dashTop + 7;
  const tiles = [
    { text: 'STALL',    on: flight.stalling,                           col: '#ff3b3b' },
    { text: 'HEAT',     on: flight.heat > 0.25,                        col: '#ff6e24' },
    { text: 'SCOOP',    on: flight.scooping,                           col: '#3ae8ff' },
    { text: 'DROP RDY', on: flight.water > 0.2 && !flight.onRunway,    col: '#ffae38' },
    { text: 'LOW FUEL', on: flight.fuel < 0.22,                        col: '#ffb42b' },
    { text: 'GEAR DN',  on: flight.gearPos > 0.85,                     col: '#42ff8a' },
  ];
  const tileW = 72;
  const startX = cx - (tiles.length * (tileW + 6)) * 0.5;
  ctx.font = '700 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < tiles.length; i += 1) {
    const t = tiles[i];
    const tx = startX + i * (tileW + 6);
    ctx.fillStyle = t.on ? t.col : '#141a22';
    ctx.fillRect(tx, annY, tileW, 18);
    ctx.strokeStyle = t.on ? '#ffffff' : '#2f3a48';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx, annY, tileW, 18);
    ctx.fillStyle = t.on ? '#0a0d12' : '#4a5768';
    ctx.fillText(t.text, tx + tileW * 0.5, annY + 9.5);
  }

  // PAPI glideslope repeater dots when approaching Runway 36
  if (papi.active && mission.getPhase() === 'APPROACH') {
    const px = cx - 44;
    const py = dashTop - 16;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.78)';
    ctx.fillRect(px - 10, py - 10, 108, 20);
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = papi.lights[i] === 'white' ? '#fffce0' : '#ff2e28';
      ctx.beginPath();
      ctx.arc(px + 10 + i * 22, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
