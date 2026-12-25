import { useEffect, useRef } from "react";
import MilestoneBadge from "./MilestoneBadge";
import StudentName from "./StudentName";
import { drawParticle, fitCanvas, makeParticle, moveParticle } from "./particles";

// The site opening: something breaks through the page from behind, shows the
// student's emblem, and leaves. Each milestone breaks through its own way.
// `cracks` is how many run out, `bend` how far they wander, `points` how
// jagged the hole is, and `dark`/`hot` colour the inside and the edge.
const STYLES = {
  1: { cracks: 9, bend: 0.5, smooth: true, jag: 0.12, dark: "#04291b", hot: "#3ecf92", edge: "#a7f0cd", width: 3 },
  2: { cracks: 0, bend: 0, smooth: true, jag: 0.07, dark: "#041f38", hot: "#36bfe0", edge: "#d8faff", width: 3 },
  3: { cracks: 12, bend: 0.34, smooth: false, jag: 0.42, dark: "#16063e", hot: "#a883ff", edge: "#ffffff", width: 2.5 },
  4: { cracks: 16, bend: 0.04, smooth: false, jag: 0.26, dark: "#3a1700", hot: "#ffc53d", edge: "#fff6cf", width: 3.5 },
  5: { cracks: 15, bend: 0.26, smooth: false, jag: 0.5, dark: "#2b0209", hot: "#ff6a3d", edge: "#ffe58a", width: 5 },
};

const SECONDS = { full: 3.4, short: 1.9 };
// Moments in the opening, as shares of its length.
const BREAK = 0.26;
const OPEN = 0.42;
const LEAVE = 0.86;

const clamp = (v) => Math.max(0, Math.min(1, v));
const share = (t, from, to) => clamp((t - from) / (to - from));
const easeOut = (v) => 1 - (1 - v) ** 3;
const overshoot = (v) => 1 + 2.4 * (v - 1) ** 3 + 1.4 * (v - 1) ** 2;
const vary = (amount) => (Math.random() - 0.5) * 2 * amount;

function crackPath(angle, length, style) {
  const joints = 9;
  const points = [[0, 0]];
  for (let i = 1; i <= joints; i += 1) {
    const r = (length * i) / joints;
    const a = angle + vary(style.bend) * (0.35 + 0.4 / i);
    points.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return points;
}

function buildScene(style, reach) {
  const main = Array.from({ length: style.cracks }, (_, i) =>
    crackPath((i / style.cracks) * Math.PI * 2 + vary(0.12), reach * (0.75 + Math.random() * 0.35), style));
  const branches = main.flatMap((points) => [3, 5].map((joint) => {
    const [x, y] = points[joint];
    const angle = Math.atan2(y, x) + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.4);
    return { joint, points: crackPath(angle, reach * 0.22, style).map(([px, py]) => [px + x, py + y]) };
  }));
  // Each corner of the hole: how far out it is, and how far it has slipped
  // sideways, so broken edges don't look like a drawn star.
  const corners = style.smooth ? 14 : 34;
  const hole = Array.from({ length: corners }, (_, i) => [
    1 + (style.smooth ? vary(style.jag) : (i % 2 ? 1 : -1) * style.jag * Math.random()),
    style.smooth ? 0 : vary(0.42),
  ]);
  const shards = Array.from({ length: style.cracks * 2 }, () => ({
    angle: Math.random() * Math.PI * 2,
    from: 0.3 + Math.random() * 0.6,
    speed: 0.5 + Math.random() * 0.9,
    size: 14 + Math.random() * 34,
    spin: vary(5),
    shape: [0, 2.1 + vary(0.5), 4.2 + vary(0.5)],
  }));
  return { main, branches, hole, shards };
}

function strokePath(ctx, points, progress, smooth) {
  const end = progress * (points.length - 1);
  if (end <= 0) return;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i <= Math.ceil(end); i += 1) {
    const part = Math.min(1, end - (i - 1));
    const [ax, ay] = points[i - 1];
    const x = ax + (points[i][0] - ax) * part;
    const y = ay + (points[i][1] - ay) * part;
    if (smooth && part === 1 && points[i + 1]) ctx.quadraticCurveTo(x, y, (x + points[i + 1][0]) / 2, (y + points[i + 1][1]) / 2);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawCracks(ctx, style, scene, progress) {
  const passes = [
    [style.width * 4, style.hot, 0.18],
    [style.width * 1.9, "#05060a", 0.75],
    [style.width * 0.8, style.hot, 1],
    [style.width * 0.3, style.edge, 1],
  ];
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const [width, color, alpha] of passes) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    scene.main.forEach((points) => strokePath(ctx, points, progress, style.smooth));
    ctx.lineWidth = width * 0.55;
    scene.branches.forEach(({ joint, points }) => strokePath(ctx, points, share(progress, joint / 9, 1), style.smooth));
  }
  ctx.globalAlpha = 1;
}

// Milestone 2 has rings running out over the water instead of cracks.
function drawRipples(ctx, style, reach, progress) {
  for (let i = 0; i < 6; i += 1) {
    const p = share(progress, i * 0.1, 0.6 + i * 0.1);
    if (!p) continue;
    ctx.globalAlpha = (1 - p) * 0.9;
    for (const [width, color] of [[14, style.hot], [4, style.edge]]) {
      ctx.lineWidth = width * (1 - p * 0.5);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, reach * easeOut(p), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function holePath(ctx, style, corners, radius, time) {
  const at = (index) => {
    const i = index % corners.length;
    const [distance, slip] = corners[i];
    const angle = ((i + slip) / corners.length) * Math.PI * 2;
    const wobble = style.smooth ? Math.sin(time * 5 + i * 1.7) * 0.02 : 0;
    const r = radius * (distance + wobble);
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  };
  const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  ctx.beginPath();
  if (style.smooth) {
    ctx.moveTo(...middle(at(0), at(1)));
    for (let i = 1; i <= corners.length; i += 1) ctx.quadraticCurveTo(...at(i), ...middle(at(i), at(i + 1)));
  } else {
    for (let i = 0; i < corners.length; i += 1) ctx.lineTo(...at(i));
  }
  ctx.closePath();
}

function drawHole(ctx, style, scene, radius, time) {
  if (radius < 1) return;
  const inside = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 1.1);
  inside.addColorStop(0, style.dark);
  inside.addColorStop(1, "#05060a");
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.8);
  light.addColorStop(0, `${style.hot}66`);
  light.addColorStop(1, `${style.hot}00`);
  holePath(ctx, style, scene.hole, radius, time);
  ctx.lineJoin = "round";
  for (const [width, color, alpha] of [[30, style.hot, 0.16], [16, style.hot, 0.35]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = inside;
  ctx.fill();
  ctx.fillStyle = light;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = style.edge;
  ctx.stroke();
}

function drawShards(ctx, style, shards, radius, progress) {
  if (progress <= 0 || progress >= 1) return;
  for (const s of shards) {
    const distance = radius * (s.from + easeOut(progress) * s.speed * 2.4);
    ctx.save();
    ctx.translate(Math.cos(s.angle) * distance, Math.sin(s.angle) * distance + progress ** 2 * 260);
    ctx.rotate(s.spin * progress);
    ctx.globalAlpha = Math.min(progress * 5, 1 - progress);
    ctx.beginPath();
    s.shape.forEach((a) => ctx.lineTo(Math.cos(a) * s.size, Math.sin(a) * s.size));
    ctx.closePath();
    ctx.fillStyle = "rgb(190 205 230 / 0.35)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = style.edge;
    ctx.stroke();
    ctx.restore();
  }
}

export default function Opening({ level, name, kind = "full", onDone }) {
  const overlay = useRef(null);
  const canvasRef = useRef(null);
  const reveal = useRef(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; }, [onDone]);

  useEffect(() => {
    const canvas = canvasRef.current;
    let ctx = fitCanvas(canvas);
    const style = STYLES[level];
    const reach = Math.hypot(window.innerWidth, window.innerHeight) * 0.6;
    const scene = buildScene(style, reach);
    const length = SECONDS[kind] * 1000;
    let particles = [];
    let burst = false;
    let start = null;
    let previous = 0;
    let frame = 0;

    const draw = (now) => {
      start ??= now;
      const t = (now - start) / length;
      if (t >= 1) return done.current();
      const step = Math.min((now - previous) / 16.7, 3);
      previous = now;
      const width = window.innerWidth;
      const height = window.innerHeight;
      const open = overshoot(share(t, BREAK, OPEN));
      const leave = share(t, LEAVE, 1);
      const radius = Math.max(0, Math.max(250, Math.min(width, height) * 0.4) * open * (1 + leave * 0.6));

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      // The screen jolts as it gives way, harder at higher milestones.
      const jolt = Math.sin(share(t, 0.08, OPEN) * Math.PI) * level * 1.6;
      ctx.translate(width / 2 + vary(jolt), height * 0.47 + vary(jolt));
      if (style.cracks) {
        ctx.save();
        drawCracks(ctx, style, scene, easeOut(share(t, 0, BREAK + 0.06)));
        ctx.restore();
      } else {
        drawRipples(ctx, style, reach, share(t, 0, 0.75));
      }
      if (t > BREAK) drawHole(ctx, style, scene, radius, t);
      drawShards(ctx, style, scene.shards, radius || 1, share(t, BREAK, 0.7));

      if (t > BREAK && !burst) {
        burst = true;
        particles = Array.from({ length: 24 + level * 14 }, () => makeParticle(level, 0, 0, 9 + level * 2, 5 + level));
      }
      if (t > OPEN && t < LEAVE && Math.random() < 0.2 + level * 0.12) {
        particles.push(makeParticle(level, vary(radius * 0.8), vary(radius * 0.6), 1.2, 4 + level * 0.6));
      }
      particles = particles.filter((p) => moveParticle(level, p, step));
      particles.forEach((p) => drawParticle(ctx, level, p));
      ctx.restore();

      const arrive = share(t, BREAK + 0.04, OPEN + 0.06);
      overlay.current.style.opacity = 1 - leave;
      overlay.current.style.backgroundColor = `rgb(5 6 10 / ${0.6 * share(t, BREAK, OPEN)})`;
      reveal.current.style.opacity = clamp(arrive * 2);
      reveal.current.style.transform = `scale(${Math.max(0, overshoot(arrive)) + leave * 0.25})`;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    const skip = () => done.current();
    const onResize = () => { ctx = fitCanvas(canvas); };
    window.addEventListener("keydown", skip);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("resize", onResize);
    };
  }, [level, kind]);

  // `dark` keeps the name's bright colours: the hole is dark in both modes.
  return (
    <div ref={overlay} onClick={onDone} className="dark fixed inset-0 z-[100] cursor-pointer overflow-hidden text-white">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      <div className="absolute inset-x-0 top-[47%] flex -translate-y-1/2 justify-center px-6">
        <div ref={reveal} className="flex max-w-xs flex-col items-center text-center opacity-0">
          <MilestoneBadge level={level} size={190} />
          <p className="mt-3 max-w-full text-2xl font-extrabold"><StudentName name={name} level={level} badge={false} /></p>
          <p className="mt-1 text-sm font-semibold text-white/85">
            {kind === "full" ? `Milestone ${level} unlocked` : `Milestone ${level}`}
          </p>
        </div>
      </div>
      <button type="button" className="absolute bottom-6 right-6 rounded-lg border border-white/40 bg-black/70 px-4 py-2 text-sm font-semibold cursor-pointer">
        Skip
      </button>
    </div>
  );
}
