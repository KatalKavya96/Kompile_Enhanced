import { useEffect, useRef } from "react";
import { drawParticle, fitCanvas, makeParticle, moveParticle } from "./particles";

const MAX = 60;
const GAP = 16; // pixels the mouse travels between two particles

// A light trail behind the mouse in the student's element. The real cursor
// stays, so nothing gets harder to click. Draws only while something moves, and
// is hidden the rest of the time, so the browser has no extra layer to blend.
export default function CursorTrail({ level }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    let ctx = fitCanvas(canvas);
    let particles = [];
    let frame = 0;
    let previous = 0;
    let last = null;

    const draw = (now) => {
      const step = Math.min((now - previous) / 16.7, 3);
      previous = now;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      particles = particles.filter((p) => moveParticle(level, p, step));
      particles.forEach((p) => drawParticle(ctx, level, p));
      frame = particles.length ? requestAnimationFrame(draw) : 0;
      canvas.hidden = !frame;
    };
    const onMove = (e) => {
      if (e.pointerType !== "mouse") return;
      if (last && Math.hypot(e.clientX - last.x, e.clientY - last.y) < GAP) return;
      last = { x: e.clientX, y: e.clientY };
      if (particles.length < MAX) particles.push(makeParticle(level, e.clientX + 6, e.clientY + 10, 0.8, 3 + level * 0.3));
      if (!frame) {
        canvas.hidden = false;
        previous = performance.now();
        frame = requestAnimationFrame(draw);
      }
    };
    const onResize = () => { ctx = fitCanvas(canvas); };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
    };
  }, [level]);

  return <canvas ref={ref} hidden aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] size-full" />;
}
