"use client";
import { useEffect, useRef } from "react";
import { makeModel } from "./shield-model";

const clamp = (t: number) => Math.min(1, Math.max(0, t));

// Draw the point field once at each size. Scroll moves the whole texture
// independently of the foreground, without repainting thousands of particles.
function field(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#58ffcc";
  for (let j = 0; j < 45; j++) {
    const v = j / 44;
    for (let i = 0; i < 198; i++) {
      const u = i / 197;
      const t = 10 * u + 1.7 * v;
      const x = w * u,
        y =
          h *
          (0.48 +
            0.21 * Math.sin(t - 0.9) +
            0.22 * v +
            0.06 * Math.cos(18 * u - 3 * v));
      const size = ((0.7 + 0.9 * (0.5 + 0.5 * Math.sin(t * 3))) * w) / 1250;
      ctx.globalAlpha =
        (0.11 + 0.52 * Math.sin(v * Math.PI) ** 2) *
        Math.sin(Math.PI * u) ** 0.8;
      ctx.fillRect(x, y, size, size);
    }
  }
  for (let i = 0; i < 210; i++) {
    const x = w * (0.5 + 0.48 * Math.sin(19 * i)),
      y = h * (0.48 + 0.4 * Math.sin(137 * i));
    ctx.globalAlpha = 0.18 + (0.56 * (i % 7)) / 7;
    const s = ((0.7 + (i % 4) * 0.55) * w) / 1330;
    ctx.fillRect(x, y, s, s);
  }
}

export function ShieldScene({
  masked,
  paused,
}: {
  masked: boolean;
  paused: boolean;
}) {
  const view = useRef<HTMLCanvasElement>(null),
    stars = useRef<HTMLCanvasElement>(null);
  const update = useRef<(safe: boolean, stop: boolean) => void>(() => {});
  useEffect(() => {
    const canvas = view.current!,
      dots = stars.current!,
      stage = canvas.parentElement!;

    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let model = makeModel(canvas);
    let stopped = false,
      visible = true,
      id = 0,
      last = 0,
      pulse = performance.now();
    let progress = 0,
      x = 0,
      y = 0,
      tx = 0,
      ty = 0,
      target = 0,
      exposed = 0,
      raw = 0;
    function still() {
      return stopped || reduce.matches;
    }
    function wake() {
      if (!id && visible && !document.hidden)
        id = requestAnimationFrame(render);
    }
    function render(time: number) {
      id = 0;
      if (!visible || document.hidden) return;
      const staticView = still();
      const k = staticView ? 1 : 1 - Math.exp(-Math.min(64, time - last) / 94);
      last = time;
      const ease = (a: number, b: number) =>
        Math.abs(a - b) < 0.001 ? b : a + (b - a) * k;
      progress = ease(progress, staticView ? 0 : target);
      x = ease(x, staticView ? 0 : tx);
      y = ease(y, staticView ? 0 : ty);
      exposed = ease(exposed, raw);
      const sweep = staticView ? 1 : clamp((time - pulse) / 1050);
      const turn = progress * progress * (3 - 2 * progress);
      const split = Math.sin(turn * Math.PI);
      const yaw =
        -0.49 + turn * 1.38 + split * 0.54 + x * 0.29 - 0.16 * exposed;
      const pitch = -0.13 + y * 0.18 + 0.3 * turn;
      const roll = -0.105 + 0.17 * turn + 0.05 * x;
      const gap = 0.045 + 0.12 * exposed + split * 0.42;
      const beam = sweep < 1 ? 1.36 - 2.72 * sweep : 2;
      model?.draw({ yaw, pitch, roll, gap, exposed, beam });
      canvas.dataset.scrollProgress = progress.toFixed(3);
      stage.dataset.renderer = model ? "webgl" : "fallback";
      stage.style.setProperty("--turn", yaw + "rad");
      stage.style.setProperty("--pitch", pitch + "rad");
      stage.style.setProperty("--roll", roll + "rad");
      stage.style.setProperty("--depth", 12 + gap * 51 + "px");
      stage.style.setProperty("--dx", x * 14 + turn * 28 + "px");
      stage.style.setProperty("--dy", y * 12 - turn * 32 + "px");
      if (
        !staticView &&
        (sweep < 1 ||
          x !== tx ||
          y !== ty ||
          progress !== target ||
          exposed !== raw)
      )
        wake();
    }
    function scroll() {
      if (still() || !visible) return;
      const mobile = innerWidth <= 720;
      const range = mobile
        ? Math.min(460, innerHeight * 0.6)
        : Math.min(300, innerHeight * 0.4);
      target = clamp((window.scrollY - (mobile ? 70 : 0)) / range);
      wake();
    }
    function resize() {
      const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
      for (const c of [canvas, dots]) {
        c.width = Math.max(1, Math.round(c.clientWidth * ratio));
        c.height = Math.max(1, Math.round(c.clientHeight * ratio));
      }
      field(dots);
      scroll();
      wake();
    }
    function reset() {
      tx = ty = 0;
      scroll();
      wake();
    }
    function pointer(e: PointerEvent) {
      if (still() || !visible || e.pointerType === "touch") return;
      const rect = stage.getBoundingClientRect();
      tx = 2 * clamp((e.clientX - rect.left) / rect.width) - 1;
      ty = 2 * clamp((e.clientY - rect.top) / rect.height) - 1;
      wake();
    }
    function lose(e: Event) {
      e.preventDefault();
      model = undefined;
      wake();
    }
    function restore() {
      model = makeModel(canvas);
      resize();
    }
    function visibility() {
      if (!document.hidden) reset();
    }
    update.current = (safe, stop) => {
      if (raw !== Number(!safe)) pulse = performance.now();
      raw = Number(!safe);
      stopped = stop;
      reset();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) reset();
    });
    observer.observe(stage);
    const size = new ResizeObserver(resize);
    size.observe(canvas);
    canvas.addEventListener("webglcontextlost", lose);
    canvas.addEventListener("webglcontextrestored", restore);
    window.addEventListener("scroll", scroll, { passive: true });
    document.addEventListener("visibilitychange", visibility);
    reduce.addEventListener("change", reset);
    stage.addEventListener("pointermove", pointer);
    stage.addEventListener("pointerleave", reset);
    resize();
    return () => {
      cancelAnimationFrame(id);
      observer.disconnect();
      size.disconnect();
      window.removeEventListener("scroll", scroll);
      document.removeEventListener("visibilitychange", visibility);
      reduce.removeEventListener("change", reset);
      stage.removeEventListener("pointermove", pointer);
      stage.removeEventListener("pointerleave", reset);
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", restore);
      model?.dispose();
    };
  }, []);
  useEffect(() => update.current(masked, paused), [masked, paused]);
  return (
    <>
      <canvas ref={stars} className="star-field" aria-hidden="true" />
      <div className="projection" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="crest" aria-hidden="true">
        <i />
        <i />
        <i>
          <svg viewBox="0 0 100 100">
            <path
              d="M25 49 43 66 76 32"
              fill="none"
              stroke="white"
              strokeWidth="10"
            />
          </svg>
        </i>
      </div>
      <canvas ref={view} className="shield-scene" aria-hidden="true" />
    </>
  );
}
