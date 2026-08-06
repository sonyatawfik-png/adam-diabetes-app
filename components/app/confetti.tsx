"use client";
/**
 * Confetti — a dependency-free canvas burst for goal moments.
 * Fire anywhere with celebrate(); respects prefers-reduced-motion by
 * degrading to nothing (the toast still tells the story in words).
 */
import { useEffect, useRef } from "react";
import { success } from "@/lib/haptics";

/** Ask the host to run one confetti burst (plus a success haptic). */
export function celebrate() {
  if (typeof window === "undefined") return;
  success();
  window.dispatchEvent(new CustomEvent("gt-celebrate"));
}

const COLORS = ["#30D5C8", "#5AA9F2", "#FFB340", "#FF6B9D", "#B4A0FF"];

export function ConfettiHost() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    let raf = 0;
    let particles: { x: number; y: number; vx: number; vy: number; r: number; c: string; rot: number; vr: number; life: number }[] = [];

    /** Size the canvas to the viewport (device-pixel aware). */
    function fit() {
      canvas.width = innerWidth * devicePixelRatio;
      canvas.height = innerHeight * devicePixelRatio;
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    }

    /** One frame: integrate simple physics, cull dead particles. */
    function frame() {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      particles = particles.filter(p => p.life > 0);
      for (const p of particles) {
        p.vy += 0.18; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= 1;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, p.life / 30);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
        ctx.restore();
      }
      if (particles.length) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, innerWidth, innerHeight);
    }

    /** Launch a burst from the lower centre — where the save button lives. */
    function launch() {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      fit();
      for (let i = 0; i < 110; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
        const speed = 7 + Math.random() * 7;
        particles.push({
          x: innerWidth / 2 + (Math.random() - 0.5) * 120,
          y: innerHeight * 0.8,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          r: 3 + Math.random() * 4,
          c: COLORS[i % COLORS.length],
          rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
          life: 90 + Math.random() * 40
        });
      }
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    window.addEventListener("gt-celebrate", launch);
    return () => { window.removeEventListener("gt-celebrate", launch); cancelAnimationFrame(raf); };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[70]" />;
}
