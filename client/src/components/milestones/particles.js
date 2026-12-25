// The small shapes each milestone throws off, shared by the opening and the
// cursor trail: leaves, drops, sparks, stars and embers.
export const PARTICLE_COLORS = {
  1: ["#3ecf92", "#0f9d63", "#a7f0cd"],
  2: ["#36bfe0", "#7fe3f7", "#3b82f6"],
  3: ["#a883ff", "#7c3aed", "#e2d4ff"],
  4: ["#ffc53d", "#f59e0b", "#ffe9a3"],
  5: ["#ff6a3d", "#ffb347", "#e11d2e"],
};
const GRAVITY = { 1: 0.02, 2: 0.12, 3: 0, 4: 0.01, 5: -0.05 };

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function makeParticle(level, x, y, speed = 1, size = 5) {
  const angle = Math.random() * Math.PI * 2;
  const v = speed * (0.4 + Math.random() * 0.6);
  return {
    x, y,
    vx: Math.cos(angle) * v,
    vy: Math.sin(angle) * v,
    size: size * (0.6 + Math.random() * 0.8),
    turn: Math.random() * 6,
    spin: (Math.random() - 0.5) * 0.15,
    life: 1,
    fade: 0.016 + Math.random() * 0.016,
    color: pick(PARTICLE_COLORS[level]),
  };
}

// `step` is the time since the last frame, where 1 is a 60th of a second.
export function moveParticle(level, p, step) {
  p.vy += GRAVITY[level] * step;
  p.x += p.vx * step;
  p.y += p.vy * step;
  p.turn += p.spin * step;
  p.life -= p.fade * step;
  return p.life > 0;
}

const SHAPES = {
  1: (c, s) => { c.moveTo(0, -s * 1.5); c.quadraticCurveTo(s * 1.3, 0, 0, s * 1.5); c.quadraticCurveTo(-s * 1.3, 0, 0, -s * 1.5); },
  2: (c, s) => { c.moveTo(0, -s * 1.5); c.bezierCurveTo(s * 1.4, s * 0.4, s * 0.8, s * 1.3, 0, s * 1.3); c.bezierCurveTo(-s * 0.8, s * 1.3, -s * 1.4, s * 0.4, 0, -s * 1.5); },
  3: (c, s) => { c.moveTo(s * 0.5, -s * 2); c.lineTo(-s * 0.8, s * 0.3); c.lineTo(0, s * 0.3); c.lineTo(-s * 0.5, s * 2); c.lineTo(s * 0.8, -s * 0.4); c.lineTo(0, -s * 0.4); },
  4: (c, s) => { for (let i = 0; i < 8; i += 1) { const r = i % 2 ? s * 0.4 : s * 1.5; c.lineTo(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r); } },
  5: (c, s) => c.arc(0, 0, s * 0.8, 0, Math.PI * 2),
};

export function drawParticle(ctx, level, p) {
  ctx.save();
  ctx.globalAlpha *= Math.min(1, p.life * 1.5);
  ctx.translate(p.x, p.y);
  if (level !== 2) ctx.rotate(p.turn); // drops fall upright
  ctx.fillStyle = p.color;
  ctx.beginPath();
  SHAPES[level](ctx, p.size * (level === 5 ? p.life : 1));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Sizes a canvas to the window, sharp but not wasteful on dense screens.
export function fitCanvas(canvas) {
  const scale = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = window.innerWidth * scale;
  canvas.height = window.innerHeight * scale;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return ctx;
}
