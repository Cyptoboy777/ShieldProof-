"use client";
import { useEffect, useRef, type ReactNode } from "react";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Cascades children marked with [data-rise] in once they scroll into view. */
export function Reveal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (still() || !("IntersectionObserver" in window)) return;
    el.classList.add("armed");
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.remove("armed");
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={"reveal " + className}>
      {children}
    </div>
  );
}

/** Document under a UV lens: raw text outside, redacted inside the lens. */
export function Lens() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (still()) return;
    let x = 0.45,
      y = 0.45,
      tx = x,
      ty = y,
      held = 0,
      raf = 0,
      seen = true;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = clamp((e.clientX - r.left) / r.width);
      ty = clamp((e.clientY - r.top) / r.height);
      held = performance.now() + 2500;
    };
    const frame = (t: number) => {
      if (t > held) {
        tx = 0.45 + 0.14 * Math.sin(t / 1700);
        ty = 0.52 + 0.24 * Math.sin(t / 1100);
      }
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      el.style.setProperty("--x", x * 100 + "%");
      el.style.setProperty("--y", y * 100 + "%");
      el.style.setProperty("--ry", (x - 0.5) * 9 + "deg");
      el.style.setProperty("--rx", (0.5 - y) * 7 + "deg");
      if (seen) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      seen = e.isIntersecting;
      if (seen) raf = requestAnimationFrame(frame);
    });
    io.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", move);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", move);
    };
  }, []);
  const sheet = (masked: boolean) => {
    const v = (raw: string, kind: string) =>
      masked ? <i className="bar-x">{kind}</i> : <em>{raw}</em>;
    return (
      <div className={"sheet " + (masked ? "sheet-safe" : "sheet-raw")}>
        <strong>Offer letter</strong>
        <span>To {v("Maya Chen", "name")}</span>
        <span>Mail {v("maya@example.com", "email")}</span>
        <span>Phone {v("+1 415 555 0136", "phone")}</span>
        <span>Salary {v("$92,000", "salary")}</span>
        <span>API key {v("sk_demo_9fQ2x7", "secret")}</span>
        <span className="filler" />
        <span className="filler short" />
      </div>
    );
  };
  return (
    <div
      className="lens"
      ref={ref}
      aria-label="Demo: a lens that redacts a sample letter"
      role="img"
    >
      <div className="tilt">
        {sheet(false)}
        {sheet(true)}
        <div className="ring" />
      </div>
    </div>
  );
}

/** Scroll-scrubbed canvas: loose words -> page -> detected -> redacted -> shield. */
export function Story() {
  const wrap = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = wrap.current!,
      cv = canvas.current!,
      g = cv.getContext("2d")!;
    const reduced = still();
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Words laid out as rows on a page, in a -1..1 space.
    const words: {
      x: number;
      y: number;
      w: number;
      sx: number;
      sy: number;
      hot: boolean;
      hx: number;
      hy: number;
      hw: number;
    }[] = [];
    for (let row = 0; row < 13; row++) {
      let x = -0.62;
      while (x < 0.5) {
        const w = 0.07 + rnd() * 0.17;
        if (x + w > 0.64) break;
        words.push({
          x,
          y: -0.78 + row * 0.13,
          w,
          sx: rnd() * 3.2 - 1.6,
          sy: rnd() * 2.6 - 1.3,
          hot: rnd() < 0.17,
          hx: 0,
          hy: 0,
          hw: 0,
        });
        x += w + 0.035;
      }
    }
    // Targets for the final shield: each row fills the outline edge to edge.
    const rows = 11;
    words.forEach((p, i) => {
      const per = Math.ceil(words.length / rows);
      const row = Math.floor(i / per),
        col = i % per;
      const count = Math.min(per, words.length - row * per);
      const y = -0.7 + (row / (rows - 1)) * 1.4;
      const half =
        y < 0 ? 0.62 : 0.62 * Math.sqrt(Math.max(0.04, 1 - (y / 0.8) ** 2));
      p.hw = (half * 2) / count;
      p.hx = -half + (col + 0.5) * p.hw;
      p.hy = y;
    });
    const ease = (t: number) => t * t * (3 - 2 * t);
    const step = (p: number, a: number, b: number) =>
      ease(clamp((p - a) / (b - a)));
    let now = -1,
      raf = 0,
      seen = false;
    const draw = (p: number) => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      const w = cv.clientWidth,
        h = cv.clientHeight;
      if (
        cv.width !== Math.round(w * dpr) ||
        cv.height !== Math.round(h * dpr)
      ) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const s = Math.min(w / 1.7, h / 2);
      g.translate(w / 2, h / 2);
      const gather = step(p, 0.02, 0.28),
        found = step(p, 0.32, 0.48),
        mask = step(p, 0.52, 0.68),
        shield = step(p, 0.76, 0.96);
      g.globalAlpha = gather * (1 - shield) * 0.9;
      g.strokeStyle = "#7c5cff";
      g.lineWidth = 1.5;
      g.strokeRect(-0.74 * s, -0.92 * s, 1.48 * s, 1.84 * s);
      words.forEach((q) => {
        const px = q.sx + (q.x - q.sx) * gather,
          py = q.sy + (q.y - q.sy) * gather;
        const cx = px + (q.hx - q.w / 2 - px) * shield,
          cy = py + (q.hy - py) * shield;
        const ww = q.w + (q.hw - 0.014 - q.w) * shield;
        const x = (cx + (q.w - q.hw + 0.014) * 0.5 * shield) * s,
          y = cy * s;
        g.globalAlpha = 0.35 + 0.65 * gather;
        g.fillStyle =
          q.hot && found > 0 ? "#d9ff3f" : shield > 0.5 ? "#7c5cff" : "#aaa3d6";
        const tall =
          (q.hot ? 0.035 + 0.035 * found : 0.035) * s + 0.075 * s * shield;
        g.fillRect(x, y - tall / 2, ww * s, tall);
        if (q.hot && mask > 0) {
          g.globalAlpha = 1 - shield;
          g.fillStyle = "#05040c";
          g.fillRect(x - 3, y - tall / 2 - 1, (ww * s + 6) * mask, tall + 2);
          g.strokeStyle = "#ff5c93";
          g.lineWidth = 1;
          g.strokeRect(x - 3, y - tall / 2 - 1, (ww * s + 6) * mask, tall + 2);
        }
      });
      if (p > 0.3 && p < 0.7) {
        g.globalAlpha = 0.9;
        g.fillStyle = "#d9ff3f";
        g.fillRect(
          -0.8 * s,
          (-0.92 + 1.84 * step(p, 0.3, 0.68)) * s,
          1.6 * s,
          2,
        );
      }
      if (shield > 0) {
        g.globalAlpha = shield;
        g.strokeStyle = "#f1efff";
        g.lineWidth = 0.075 * s;
        g.lineCap = g.lineJoin = "round";
        g.beginPath();
        g.moveTo(-0.26 * s, -0.04 * s);
        g.lineTo(-0.06 * s, 0.17 * s);
        g.lineTo(0.3 * s, -0.24 * s);
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    const target = () => {
      const r = el.getBoundingClientRect();
      return clamp(-r.top / Math.max(1, r.height - innerHeight));
    };
    const frame = () => {
      const t = reduced ? 0.66 : target();
      now = now < 0 ? t : now + (t - now) * 0.12;
      draw(now);
      el.dataset.stage = String(
        now < 0.3 ? 0 : now < 0.5 ? 1 : now < 0.74 ? 2 : 3,
      );
      el.style.setProperty("--p", String(now));
      if (seen) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      seen = e.isIntersecting;
      if (seen) raf = requestAnimationFrame(frame);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);
  const steps = [
    [
      "Paste",
      "Drop in text or open a TXT, MD or PDF file. It is read in your browser.",
    ],
    ["Detect", "Rules mark emails, phones, keys, bank details and more."],
    ["Mask", "Each match becomes a labelled placeholder you can safely share."],
    [
      "Prove",
      "Connect Terminal 3 for a receipt that holds counts, never your text.",
    ],
  ];
  return (
    <section
      className="story"
      ref={wrap}
      data-stage="0"
      aria-label="How it works"
    >
      <div className="stage">
        <canvas ref={canvas} aria-hidden="true" />
        <div className="frame story-copy">
          <h2>How it works</h2>
          <ol>
            {steps.map(([name, body]) => (
              <li key={name}>
                <b>{name}</b>
                <p>{body}</p>
              </li>
            ))}
          </ol>
          <div className="progress" aria-hidden="true">
            <i />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Two rows of detector names that travel with the page scroll. */
export function Ticker() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (still()) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current!;
      el.style.setProperty(
        "--shift",
        (innerHeight - el.getBoundingClientRect().top) * 0.28 + "px",
      );
    };
    const scroll = () => (raf ||= requestAnimationFrame(update));
    addEventListener("scroll", scroll, { passive: true });
    update();
    return () => {
      removeEventListener("scroll", scroll);
      cancelAnimationFrame(raf);
    };
  }, []);
  const rows = [
    [
      "Email",
      "Phone",
      "Name",
      "Address",
      "Salary",
      "Bank account",
      "Card number",
    ],
    [
      "API key",
      "JWT",
      "Private key",
      "Recovery words",
      "Aadhaar",
      "PAN",
      "SSN",
    ],
  ];
  return (
    <div className="ticker" ref={ref} aria-label="Data types it looks for">
      {rows.map((row, i) => (
        <div key={i}>
          {[...row, ...row, ...row].map((w, j) => (
            <span key={j} aria-hidden={j >= row.length}>
              {w}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Privacy score as a security-print rosette that gets rougher as risk rises. */
export function Rosette({ score, idle }: { score: number; idle: boolean }) {
  const risk = idle ? 0 : (100 - score) / 100;
  const path = (lobes: number, amp: number) =>
    Array.from({ length: 241 }, (_, i) => {
      const a = (i / 240) * Math.PI * 2;
      const r = 40 + amp * Math.sin(a * lobes);
      return `${i ? "L" : "M"}${(60 + r * Math.cos(a)).toFixed(2)} ${(60 + r * Math.sin(a)).toFixed(2)}`;
    }).join("") + "Z";
  return (
    <div
      className="score"
      data-level={
        idle ? "idle" : score >= 80 ? "good" : score >= 50 ? "mid" : "low"
      }
    >
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <g className="spin">
          {[0, 1, 2].map((i) => (
            <path
              key={i}
              d={path(12, 3 + risk * 9)}
              transform={`rotate(${i * 10} 60 60)`}
            />
          ))}
        </g>
        <circle
          cx="60"
          cy="60"
          r="55"
          pathLength="100"
          strokeDasharray={`${idle ? 0 : score} 100`}
        />
      </svg>
      <b>{idle ? "–" : score}</b>
    </div>
  );
}
