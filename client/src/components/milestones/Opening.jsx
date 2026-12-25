import { useEffect, useRef } from "react";
import MilestoneBadge from "./MilestoneBadge";
import StudentName from "./StudentName";
import { drawParticle, makeParticle } from "./particles";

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

const LENGTH = { full: 2200, short: 1100 }; // milliseconds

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
    return crackPath(angle, reach * 0.22, style).map(([px, py]) => [px + x, py + y]);
  }));
  // Each corner of the hole: how far out it is, and how far it has slipped
  // sideways, so broken edges don't look like a drawn star.
  const corners = style.smooth ? 14 : 34;
  const hole = Array.from({ length: corners }, (_, i) => [
    1 + (style.smooth ? vary(style.jag) : (i % 2 ? 1 : -1) * style.jag * Math.random()),
    style.smooth ? 0 : vary(0.42),
  ]);
  return { main, branches, hole };
}

function strokePath(ctx, points, smooth) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i += 1) {
    const [x, y] = points[i];
    const next = points[i + 1];
    if (smooth && next) ctx.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function paintCracks(ctx, style, { main, branches }) {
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
    main.forEach((points) => strokePath(ctx, points, style.smooth));
    ctx.lineWidth = width * 0.55;
    branches.forEach((points) => strokePath(ctx, points, style.smooth));
  }
}

function paintRing(ctx, style, radius) {
  for (const [width, color] of [[12, style.hot], [4, style.edge]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function paintHole(ctx, style, corners, radius) {
  const at = (index) => {
    const i = index % corners.length;
    const [distance, slip] = corners[i];
    const angle = ((i + slip) / corners.length) * Math.PI * 2;
    return [Math.cos(angle) * radius * distance, Math.sin(angle) * radius * distance];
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
  ctx.lineJoin = "round";
  for (const [width, alpha] of [[30, 0.16], [16, 0.35]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.strokeStyle = style.hot;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const [from, to, reach] of [[style.dark, "#05060a", 1.1], [`${style.hot}66`, `${style.hot}00`, 0.8]]) {
    const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * reach);
    fill.addColorStop(0, from);
    fill.addColorStop(1, to);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = style.edge;
  ctx.stroke();
}

function paintShards(ctx, style, radius) {
  for (let n = 0; n < style.cracks; n += 1) {
    const angle = Math.random() * Math.PI * 2;
    const distance = radius * (0.7 + Math.random() * 0.8);
    const size = 12 + Math.random() * 30;
    ctx.save();
    ctx.translate(Math.cos(angle) * distance, Math.sin(angle) * distance);
    ctx.rotate(Math.random() * 6);
    ctx.beginPath();
    [0, 2.1 + vary(0.5), 4.2 + vary(0.5)].forEach((a) => ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size));
    ctx.closePath();
    ctx.fillStyle = "rgb(190 205 230 / 0.35)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = style.edge;
    ctx.stroke();
    ctx.restore();
  }
}

function paintParticles(ctx, level, count, radius) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const distance = radius * Math.sqrt(0.05 + Math.random());
    drawParticle(ctx, level, makeParticle(level, Math.cos(angle) * distance, Math.sin(angle) * distance, 0, 5 + level * 0.7));
  }
}

// Every part is painted once on its own layer. After that only `transform`
// and `opacity` change, which the graphics chip does by itself, so the
// opening stays smooth even while the page behind it is still loading.
function play(stage, level, kind) {
  const style = STYLES[level];
  const width = window.innerWidth;
  const height = window.innerHeight;
  const reach = Math.hypot(width, height) * 0.6;
  const radius = Math.max(250, Math.min(width, height) * 0.4);
  const scene = buildScene(style, reach);
  const scale = Math.min(window.devicePixelRatio || 1, 1.5);
  const timing = { duration: LENGTH[kind], fill: "both" };

  const layer = (w, h, paint, keyframes) => {
    const canvas = document.createElement("canvas");
    canvas.width = w * scale;
    canvas.height = h * scale;
    canvas.style.cssText = `position:absolute;left:${-w / 2}px;top:${-h / 2}px;width:${w}px;height:${h}px;will-change:transform,opacity`;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, (w * scale) / 2, (h * scale) / 2);
    paint(ctx);
    stage.append(canvas);
    canvas.animate(keyframes, timing);
  };

  if (style.cracks) {
    layer(width * 1.1, height * 1.1, (ctx) => paintCracks(ctx, style, scene), [
      { offset: 0, transform: "scale(0)", easing: "cubic-bezier(0.1, 0.8, 0.3, 1)" },
      { offset: 0.22, transform: "scale(1)" },
      { offset: 1, transform: "scale(1)" },
    ]);
  } else {
    for (const start of [0, 0.1, 0.2]) {
      const size = Math.min(width, height);
      layer(size, size, (ctx) => paintRing(ctx, style, size / 2 - 8), [
        { offset: 0, transform: "scale(0)", opacity: 1 },
        { offset: start, transform: "scale(0)", opacity: 1, easing: "cubic-bezier(0.2, 0.6, 0.4, 1)" },
        { offset: start + 0.5, transform: `scale(${(reach * 2) / size})`, opacity: 0 },
        { offset: 1, transform: `scale(${(reach * 2) / size})`, opacity: 0 },
      ]);
    }
  }
  const burst = (spread, turn, fall) => [
    { offset: 0, transform: "scale(0)", opacity: 0 },
    { offset: 0.17, transform: "scale(0.1)", opacity: 1, easing: "cubic-bezier(0.1, 0.7, 0.4, 1)" },
    { offset: 0.65, transform: `translateY(${fall}px) scale(${spread}) rotate(${turn}deg)`, opacity: 0 },
    { offset: 1, transform: `translateY(${fall}px) scale(${spread}) rotate(${turn}deg)`, opacity: 0 },
  ];
  const holeSize = radius * 2 * (1 + style.jag) + 40;
  layer(holeSize, holeSize, (ctx) => paintHole(ctx, style, scene.hole, radius), [
    { offset: 0, transform: "scale(0)" },
    { offset: 0.17, transform: "scale(0)", easing: "cubic-bezier(0.2, 0.9, 0.4, 1)" },
    { offset: 0.29, transform: "scale(1.07)", easing: "ease-in-out" },
    { offset: 0.38, transform: "scale(1)" },
    { offset: 0.84, transform: "scale(1)", easing: "ease-in" },
    { offset: 1, transform: "scale(1.6)" },
  ]);
  const box = radius * 3.2;
  if (style.cracks) {
    layer(box, box, (ctx) => paintShards(ctx, style, radius), burst(1.5, 25, 60));
    layer(box, box, (ctx) => paintShards(ctx, style, radius), burst(2.1, -40, 110));
  }
  layer(box, box, (ctx) => paintParticles(ctx, level, 10 + level * 5, radius * 1.4), burst(1.3, 30, 20));
  layer(box, box, (ctx) => paintParticles(ctx, level, 10 + level * 5, radius * 1.4), burst(1.9, -20, 40));
  // Then a few drift past the emblem: embers and stars up, the rest down.
  const drift = level >= 4 ? -90 : 90;
  layer(box, box, (ctx) => paintParticles(ctx, level, 8 + level * 3, radius * 0.85), [
    { offset: 0, transform: `translateY(${-drift}px)`, opacity: 0 },
    { offset: 0.34, transform: `translateY(${-drift}px)`, opacity: 0 },
    { offset: 0.5, opacity: 1 },
    { offset: 1, transform: `translateY(${drift}px)`, opacity: 1 },
  ]);

  // The screen jolts as it gives way, harder at higher milestones.
  const push = (x, y) => `translate(${x * level}px, ${y * level}px)`;
  stage.animate(
    [push(0, 0), push(-1.5, 1), push(1.5, -1.2), push(-1, -0.8), push(0.8, 1), push(0, 0)].map((transform) => ({ transform })),
    { duration: LENGTH[kind] * 0.3, delay: LENGTH[kind] * 0.05 },
  );
  return timing;
}

export default function Opening({ level, name, kind = "full", onDone }) {
  const overlay = useRef(null);
  const backdrop = useRef(null);
  const stage = useRef(null);
  const reveal = useRef(null);

  useEffect(() => {
    let live = true;
    let ending;
    const layers = stage.current;
    // Painting the layers waits for a free moment, so it doesn't hold up the page.
    const whenFree = window.requestIdleCallback ?? ((run) => setTimeout(run, 100));
    whenFree(() => {
      if (!live) return;
      const timing = play(layers, level, kind);
      backdrop.current.animate([{ opacity: 0 }, { offset: 0.17, opacity: 0 }, { offset: 0.34, opacity: 0.6 }, { opacity: 0.6 }], timing);
      reveal.current.animate([
        { transform: "scale(0)", opacity: 0 },
        { offset: 0.21, transform: "scale(0)", opacity: 0, easing: "cubic-bezier(0.2, 0.9, 0.4, 1)" },
        { offset: 0.33, transform: "scale(1.12)", opacity: 1, easing: "ease-in-out" },
        { offset: 0.42, transform: "scale(1)", opacity: 1 },
        { offset: 0.84, transform: "scale(1)", opacity: 1, easing: "ease-in" },
        { transform: "scale(1.25)", opacity: 1 },
      ], timing);
      ending = overlay.current.animate([{ opacity: 1 }, { offset: 0.84, opacity: 1 }, { opacity: 0 }], timing);
      ending.onfinish = onDone;
    }, { timeout: 400 });

    window.addEventListener("keydown", onDone);
    return () => {
      live = false;
      if (ending) ending.onfinish = null;
      layers.replaceChildren();
      window.removeEventListener("keydown", onDone);
    };
  }, [level, kind, onDone]);

  // `dark` keeps the name's bright colours: the hole is dark in both modes.
  return (
    <div ref={overlay} onClick={onDone} className="dark fixed inset-0 z-[100] cursor-pointer overflow-hidden text-white">
      <div ref={backdrop} className="absolute inset-0 bg-[#05060a] opacity-0" />
      <div ref={stage} aria-hidden="true" className="absolute left-1/2 top-[47%]" />
      <div className="absolute inset-x-0 top-[47%] flex -translate-y-1/2 justify-center px-6">
        <div ref={reveal} className="flex max-w-xs flex-col items-center text-center opacity-0 will-change-transform">
          <MilestoneBadge level={level} size={190} still />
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
