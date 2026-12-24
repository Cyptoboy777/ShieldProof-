"use client";
import { useEffect, useRef } from "react";
import "./lens.css";

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Document under a redaction lens: raw text outside, redacted inside the lens. */
export function Lens() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let x = 0.45,
      y = 0.45,
      tx = x,
      ty = y,
      held = 0,
      raf = 0,
      seen = false;
    const move = (e: PointerEvent) => {
      if (reduced.matches) return;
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
    const sync = () => {
      cancelAnimationFrame(raf);
      if (seen && !reduced.matches) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      sync();
    });
    reduced.addEventListener("change", sync);
    io.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", move);
    return () => {
      reduced.removeEventListener("change", sync);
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
