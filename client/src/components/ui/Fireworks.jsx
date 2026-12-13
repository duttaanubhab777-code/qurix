import { useEffect, useImperativeHandle, useRef } from "react";

/**
 * Lightweight celebration layer (rockets, firework bursts, confetti).
 *
 * Performance rules (so it never lags, even on low-end phones):
 *  - one transparent <canvas>, pointer-events: none, DPR capped at 1.5
 *  - no shadowBlur / filters; trails come from a cheap destination-out fade
 *  - particle counts are capped and halved in [data-motion="lite"]
 *  - the rAF loop only runs while particles exist, then stops completely
 *  - paused automatically when the tab is hidden
 *  - fully disabled in [data-motion="off"] (reduced-motion users)
 *
 * Usage:
 *   const fx = useRef(null);
 *   <Fireworks ref={fx} />
 *   fx.current.show({ x, y })      // rocket + burst at a screen point
 *   fx.current.burst(x, y)         // instant burst
 *   fx.current.confetti()          // confetti rain from the top
 *   fx.current.celebrate(points)   // full show over the given [{x,y}] points
 */

const COLORS = [
  "#fbbf24",
  "#f59e0b",
  "#60a5fa",
  "#818cf8",
  "#a78bfa",
  "#f472b6",
  "#34d399",
  "#fb7185",
  "#ffffff",
];

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

const motionMode = () =>
  (typeof document !== "undefined" && document.documentElement.dataset.motion) || "full";

export default function Fireworks({ ref }) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    parts: [],
    rockets: [],
    raf: 0,
    last: 0,
    w: 0,
    h: 0,
    dpr: 1,
    timers: new Set(),
  });

  const resize = () => {
    const c = canvasRef.current;
    if (!c) return;
    const st = stateRef.current;
    st.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    st.w = window.innerWidth;
    st.h = window.innerHeight;
    c.width = Math.round(st.w * st.dpr);
    c.height = Math.round(st.h * st.dpr);
    c.style.width = `${st.w}px`;
    c.style.height = `${st.h}px`;
  };

  const frame = (now) => {
    const st = stateRef.current;
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    const dt = Math.min(0.04, (now - (st.last || now)) / 1000 || 0.016);
    st.last = now;

    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    // fade previous frame -> glowing trails on a transparent canvas
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(0, 0, st.w, st.h);
    ctx.globalCompositeOperation = "lighter";

    // rockets
    for (let i = st.rockets.length - 1; i >= 0; i -= 1) {
      const r = st.rockets[i];
      r.y -= r.vy * dt;
      r.x += r.vx * dt;
      r.vy *= 0.985;
      ctx.fillStyle = "#fff7d6";
      ctx.beginPath();
      ctx.arc(r.x, r.y, 2.2, 0, 6.283);
      ctx.fill();
      if (Math.random() < 0.7) {
        st.parts.push({
          kind: "spark",
          x: r.x,
          y: r.y,
          vx: rand(-14, 14),
          vy: rand(10, 40),
          life: 0.35,
          max: 0.35,
          size: 1.4,
          color: "#fde68a",
        });
      }
      if (r.y <= r.targetY || r.vy < 40) {
        explode(r.x, r.y, r.color);
        st.rockets.splice(i, 1);
      }
    }

    // particles
    for (let i = st.parts.length - 1; i >= 0; i -= 1) {
      const p = st.parts[i];
      p.life -= dt;
      if (p.life <= 0 || p.y > st.h + 30) {
        st.parts.splice(i, 1);
        continue;
      }
      const a = Math.max(0, p.life / p.max);
      if (p.kind === "confetti") {
        p.vy += 160 * dt;
        p.vx += Math.sin(p.wob) * 30 * dt;
        p.wob += dt * 6;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.abs(Math.cos(p.wob)) * 0.9 + 0.1);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
        ctx.restore();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 1;
      } else {
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 90 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, 6.283);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    if (st.parts.length || st.rockets.length) {
      st.raf = requestAnimationFrame(frame);
    } else {
      st.raf = 0;
      st.last = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
    }
  };

  const ensureLoop = () => {
    const st = stateRef.current;
    if (!st.raf && !document.hidden) {
      st.last = 0;
      st.raf = requestAnimationFrame(frame);
    }
  };

  const explode = (x, y, color) => {
    const st = stateRef.current;
    const lite = motionMode() === "lite";
    const n = lite ? 26 : 52;
    const base = color || pick(COLORS);
    const ring = Math.random() < 0.4;
    for (let i = 0; i < n; i += 1) {
      const ang = (i / n) * 6.283 + rand(-0.08, 0.08);
      const speed = ring ? rand(150, 170) : rand(60, 230);
      st.parts.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        life: rand(0.9, 1.5),
        max: 1.5,
        size: rand(1.4, 2.6),
        color: Math.random() < 0.25 ? pick(COLORS) : base,
      });
    }
    // small bright flash
    st.parts.push({
      kind: "spark",
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.18,
      max: 0.18,
      size: 9,
      color: "#fff8dc",
    });
    ensureLoop();
  };

  const api = {
    burst(x, y, color) {
      if (motionMode() === "off") return;
      explode(x, y, color);
    },
    show({ x, y, color } = {}) {
      if (motionMode() === "off") return;
      const st = stateRef.current;
      const sx = x ?? st.w / 2;
      const ty = y ?? st.h * 0.3;
      st.rockets.push({
        x: sx + rand(-30, 30),
        y: st.h + 10,
        vx: rand(-25, 25),
        vy: Math.max(520, (st.h - ty) * 1.55),
        targetY: ty,
        color: color || pick(COLORS),
      });
      ensureLoop();
    },
    confetti(count = 90) {
      if (motionMode() === "off") return;
      const st = stateRef.current;
      const n = motionMode() === "lite" ? Math.round(count / 2) : count;
      for (let i = 0; i < n; i += 1) {
        const life = rand(2.8, 4.2);
        st.parts.push({
          kind: "confetti",
          x: rand(0, st.w),
          y: rand(-st.h * 0.25, -10),
          vx: rand(-40, 40),
          vy: rand(40, 140),
          life,
          max: life,
          size: rand(3, 5.5),
          rot: rand(0, 6.28),
          vr: rand(-6, 6),
          wob: rand(0, 6.28),
          color: pick(COLORS),
        });
      }
      ensureLoop();
    },
    celebrate(points = []) {
      if (motionMode() === "off") return;
      const st = stateRef.current;
      const pts = points.length
        ? points
        : [
            { x: st.w * 0.25, y: st.h * 0.28 },
            { x: st.w * 0.75, y: st.h * 0.25 },
            { x: st.w * 0.5, y: st.h * 0.2 },
          ];
      api.confetti(80);
      pts.slice(0, 5).forEach((pt, i) => {
        const t = setTimeout(() => {
          st.timers.delete(t);
          api.show(pt);
        }, 220 + i * 360);
        st.timers.add(t);
      });
    },
  };

  useImperativeHandle(ref, () => api);

  useEffect(() => {
    resize();
    const st = stateRef.current;
    const onResize = () => resize();
    const onVis = () => {
      if (document.hidden && st.raf) {
        cancelAnimationFrame(st.raf);
        st.raf = 0;
      } else if (!document.hidden && (st.parts.length || st.rockets.length)) {
        ensureLoop();
      }
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      if (st.raf) cancelAnimationFrame(st.raf);
      st.raf = 0;
      st.timers.forEach((t) => clearTimeout(t));
      st.timers.clear();
      st.parts = [];
      st.rockets = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[60]"
    />
  );
}
