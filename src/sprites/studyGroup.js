import { circle, ellipse, box } from './shapes.js';

const PALETTES = [
  { shirt: '#4ea8de', pants: '#264653', pack: '#f2b134', hair: '#2b1e16', skin: '#d1966a' },
  { shirt: '#f28482', pants: '#3d405b', pack: '#457b9d', hair: '#1f1916', skin: '#c48358' },
  { shirt: '#52b788', pants: '#1d3557', pack: '#e76f51', hair: '#231b17', skin: '#c98a5e' },
  { shirt: '#9b5de5', pants: '#2b2d42', pack: '#f4a261', hair: '#2c221e', skin: '#d69c72' },
  { shirt: '#f9c74f', pants: '#264653', pack: '#3d5a80', hair: '#1e1815', skin: '#bf7e54' },
];

function drawSideStudent(ctx, x, y, phase, pal) {
  const s = Math.sin(phase);
  const bob = Math.abs(Math.cos(phase)) * 0.025;

  // Ground shadow under feet
  ellipse(ctx, x, y + 0.24, 0.16, 0.045, 'rgba(0,0,0,0.32)');

  ctx.save();
  ctx.translate(x, y - bob);

  // Back leg & shoe
  const backLeg = -s * 0.09;
  box(ctx, -0.04 + backLeg, 0.02, 0.065, 0.19, 0.02, pal.pants);
  box(ctx, -0.04 + backLeg, 0.19, 0.095, 0.045, 0.015, '#1d1e22');

  // Back arm
  const backArm = s * 0.07;
  box(ctx, -0.03 + backArm, -0.15, 0.055, 0.15, 0.02, pal.skin);

  // Backpack behind torso
  box(ctx, -0.16, -0.18, 0.1, 0.18, 0.03, pal.pack);

  // Torso / shirt
  box(ctx, -0.08, -0.18, 0.16, 0.22, 0.035, pal.shirt);

  // Front leg & shoe
  const frontLeg = s * 0.09;
  box(ctx, -0.02 + frontLeg, 0.02, 0.065, 0.19, 0.02, pal.pants);
  box(ctx, -0.02 + frontLeg, 0.19, 0.095, 0.045, 0.015, '#1d1e22');

  // Front arm swinging naturally in local translated space
  const frontArm = -s * 0.07;
  box(ctx, -0.01 + frontArm, -0.15, 0.055, 0.15, 0.02, pal.skin);

  // Head with full hair cap on top so they look like students
  circle(ctx, 0, -0.27, 0.095, pal.skin);
  ellipse(ctx, -0.01, -0.325, 0.105, 0.06, pal.hair);
  box(ctx, -0.095, -0.32, 0.07, 0.09, 0.025, pal.hair);

  ctx.restore();
}

// Side-view walking pair matching the jogger/cyclist perspective.
export function drawStudyGroup(ctx, ent) {
  const look = ent.look || 0;
  const p1 = PALETTES[look % PALETTES.length];
  const p2 = PALETTES[(look + 2) % PALETTES.length];
  const phase = (ent.phase || 0) * 8;

  // Back student slightly higher & tucked behind; front student slightly lower & ahead
  drawSideStudent(ctx, -0.14, -0.06, phase + Math.PI * 0.5, p2);
  drawSideStudent(ctx, 0.12, 0.06, phase, p1);
}
