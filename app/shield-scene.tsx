"use client";

import { useEffect, useRef } from "react";

type Vec = [number, number, number];
type Point = [number, number, number];
type Face = { vertices: Vec[]; color: string; edge?: string };

/* Three-dimensional beveled geometry, perspective projection and depth sorting.
   The scene uses only synthetic geometry. It never reads a user's document. */
const outline = [
  [-1.03, 1.06],
  [0, 1.55],
  [1.03, 1.06],
  [1.03, 0.12],
  [0.79, -0.63],
  [0.36, -1.19],
  [0, -1.45],
  [-0.36, -1.19],
  [-0.79, -0.63],
  [-1.03, 0.12],
] as const;
const clamp = (n: number, upper = 1) => Math.min(upper, Math.max(0, n));

function plate(
  z: number,
  thickness: number,
  scale: number,
  main: boolean,
): Face[] {
  const ring = (r: number, d: number): Vec[] =>
    outline.map(([x, y]) => [x * scale * r, y * scale * r, z + d]);
  const back = ring(0.91, -thickness / 2);
  const lower = ring(1, -thickness / 2 + 0.06);
  const upper = ring(1, thickness / 2 - 0.06);
  const front = ring(0.91, thickness / 2);
  const faces: Face[] = [
    { vertices: back, color: main ? "#143c36" : "#102624", edge: "#39796c" },
    {
      vertices: front,
      color: main ? "metal" : "#132a28",
      edge: main ? "#c6ffe3" : "#71bda7",
    },
  ];
  for (const [a, b, colors] of [
    [back, lower, ["#466b60", "#163c35"]],
    [lower, upper, ["#68b39a", "#194f44"]],
    [upper, front, ["#b0f7d2", "#2a6353"]],
  ] as const) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      faces.push({
        vertices: [a[i], a[j], b[j], b[i]],
        color: colors[i < 4 ? 0 : 1],
      });
    }
  }
  return faces;
}

export function ShieldScene({
  masked,
  paused,
}: {
  masked: boolean;
  paused: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const active = useRef(masked);
  const frozen = useRef(paused);
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    active.current = masked;
    redraw.current();
  }, [masked]);
  useEffect(() => {
    frozen.current = paused;
    redraw.current();
  }, [paused]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const section = el.closest(".demo") as HTMLElement;
    const hero = el.closest(".hero") as HTMLElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0,
      height = 0,
      dpr = 1,
      frame = 0,
      visible = true,
      disposed = false;
    let x = 0,
      y = 0,
      p = 0,
      targetX = 0,
      targetY = 0,
      targetP = 0,
      opened = active.current ? 0 : 1;
    function schedule() {
      if (!frame && visible && !disposed) frame = requestAnimationFrame(draw);
    }
    function measure() {
      const rect = el!.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      el!.width = Math.round(width * dpr);
      el!.height = Math.round(height * dpr);
      scroll();
    }
    function scroll() {
      const rect = hero.getBoundingClientRect();
      const start = window.innerWidth <= 680 ? -100 : 74;
      targetP =
        reduced.matches || frozen.current
          ? 0
          : clamp(
              (start - rect.top) /
                (window.innerWidth >= 1000
                  ? 218
                  : Math.max(190, rect.height * 0.52)),
            );
      schedule();
    }
    function point(e: PointerEvent) {
      if (e.pointerType !== "mouse" || reduced.matches || frozen.current)
        return;
      const rect = section.getBoundingClientRect();
      targetX = (e.clientX - rect.left) / rect.width - 0.5;
      targetY = (e.clientY - rect.top) / rect.height - 0.5;
      schedule();
    }
    function leave() {
      targetX = targetY = 0;
      schedule();
    }
    function draw() {
      frame = 0;
      if (!width || !height || !ctx || !visible) return;
      if (frozen.current || reduced.matches) targetX = targetY = targetP = 0;
      const factor = reduced.matches || frozen.current ? 1 : 0.12;
      p += (targetP - p) * factor;
      x += (targetX - x) * factor;
      y += (targetY - y) * factor;
      const targetOpen = active.current ? 0 : 1;
      opened += (targetOpen - opened) * factor;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const unit = Math.min(width / 5.7, height / 3.85);
      const centerX = width * 0.5,
        centerY = height * 0.47;
      const yaw = -0.42 + 1.05 * p + 0.42 * x;
      const pitch = -0.1 + 0.34 * p - 0.24 * y;
      const roll = -0.1 + 0.21 * p;
      const sin = Math.sin,
        cos = Math.cos;
      const transform = ([vx, vy, vz]: Vec): Point => {
        const a = vx * cos(yaw) + vz * sin(yaw),
          b = -vx * sin(yaw) + vz * cos(yaw);
        const c = vy * cos(pitch) - b * sin(pitch),
          z = vy * sin(pitch) + b * cos(pitch);
        return [
          a * cos(roll) - c * sin(roll),
          a * sin(roll) + c * cos(roll),
          z,
        ];
      };
      const project = (v: Vec): Point => {
        const [a, b, z] = transform(v);
        const d = 6 / (6 - z);
        return [centerX + a * unit * d, centerY - b * unit * d, z];
      };
      const path = (pts: Point[], close = true) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (const pt of pts.slice(1)) ctx.lineTo(pt[0], pt[1]);
        if (close) ctx.closePath();
      };

      // Perspective orbit, fixed to the shield's local coordinate system.
      const ring = (radius: number, tilt: number, z: number, color: string) => {
        const pts: Point[] = [];
        for (let i = 0; i <= 96; i++) {
          const a = (i / 96) * 2 * Math.PI;
          pts.push(
            project([
              radius * cos(a),
              radius * sin(a) * cos(tilt),
              z + radius * sin(a) * sin(tilt),
            ]),
          );
        }
        path(pts, false);
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      };
      const glow = ctx.createRadialGradient(
        centerX,
        centerY,
        5,
        centerX,
        centerY,
        height * 0.58,
      );
      glow.addColorStop(0, active.current ? "#b0ffd621" : "#ffb78a1d");
      glow.addColorStop(1, "#00000000");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ring(1.88, 0, 0, "#80d8b044");
      ring(2.16, 0.82, 0, "#80d8b028");
      ring(2.36, -0.75, 0, "#80d8b024");

      const spread = 0.29 + p * 0.66 + opened * 0.22;
      const frontZ = spread;
      const meshes = [
        ...plate(-spread, 0.16, 1.05, false),
        ...plate(0, 0.18, 1, false),
        ...plate(frontZ, 0.24, 0.97, true),
      ];
      // Recessed front bars and raised green confirmation mark.
      const symbolZ = frontZ + 0.125;
      const symbols: Face[] = [];
      const surface = (poly: number[][], color: string, edge?: string) => {
        symbols.push({
          vertices: poly.map(([a, b]) => [a, b, symbolZ]),
          color,
          edge,
        });
      };
      surface(
        [
          [-0.57, 0.67],
          [0.56, 0.67],
          [0.56, 0.4],
          [-0.57, 0.4],
        ],
        "#071d1b",
        "#a5e4c685",
      );
      surface(
        [
          [-0.57, 0.22],
          [0.14, 0.22],
          [0.14, -0.05],
          [-0.57, -0.05],
        ],
        "#071d1b",
        "#a5e4c685",
      );
      surface(
        [
          [-0.2, -0.38],
          [-0.04, -0.23],
          [0.16, -0.43],
          [0.57, -0.0],
          [0.73, -0.15],
          [0.16, -0.75],
        ],
        active.current ? "#d7ffaa" : "#edba91",
      );
      const sorted = meshes
        .map((face) => ({ face, points: face.vertices.map(project) }))
        .sort(
          (a, b) =>
            a.points.reduce((n, v) => n + v[2], 0) / a.points.length -
            b.points.reduce((n, v) => n + v[2], 0) / b.points.length,
        );
      for (const { face, points } of [
        ...sorted,
        ...symbols.map((face) => ({
          face,
          points: face.vertices.map(project),
        })),
      ]) {
        path(points);
        if (face.color === "metal") {
          const grad = ctx.createLinearGradient(
            centerX - unit,
            centerY - unit * 1.5,
            centerX + unit,
            centerY + unit * 1.5,
          );
          grad.addColorStop(0, "#d7ffe0");
          grad.addColorStop(0.19, "#5d9d87");
          grad.addColorStop(0.45, "#1f4c40");
          grad.addColorStop(0.78, "#25574a");
          grad.addColorStop(1, "#8cdbb9");
          ctx.fillStyle = grad;
        } else ctx.fillStyle = face.color;
        ctx.fill();
        if (face.edge) {
          ctx.strokeStyle = face.edge;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
      section.style.setProperty("--scroll", p.toFixed(3));
      el!.dataset.scrollProgress = p.toFixed(3);
      if (
        Math.abs(p - targetP) +
          Math.abs(x - targetX) +
          Math.abs(y - targetY) +
          Math.abs(opened - targetOpen) >
        0.002
      )
        schedule();
    }
    const sizeObserver = new ResizeObserver(measure);
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        scroll();
        schedule();
      }
    });
    sizeObserver.observe(el);
    visibilityObserver.observe(section);
    window.addEventListener("scroll", scroll, { passive: true });
    section.addEventListener("pointermove", point, { passive: true });
    section.addEventListener("pointerleave", leave);
    function preference() {
      leave();
      scroll();
    }
    reduced.addEventListener("change", preference);
    redraw.current = scroll;
    measure();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      visibilityObserver.disconnect();
      window.removeEventListener("scroll", scroll);
      section.removeEventListener("pointermove", point);
      section.removeEventListener("pointerleave", leave);
      reduced.removeEventListener("change", preference);
      redraw.current = () => {};
    };
  }, []);
  return <canvas className="shield-scene" ref={canvas} aria-hidden="true" />;
}
