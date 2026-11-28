"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils/cn";

import type { ParticleForm } from "../model";
import { allocateParticles, PARTICLES_PER_SUBINDEX_POINT } from "../particles";
import type { SceneHandle } from "../scene/atmosphere-scene";

export type CanvasLayer = { form: ParticleForm; hex: string; subIndex: number };

/** Particle budgets: phones and small screens draw well under half as many. */
const BUDGET = { full: 24_000, compact: 9_000 };

function supportsWebGl(): boolean {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") ?? probe.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Full-bleed WebGL layer behind the landing hero. It is decorative for
 * assistive technology (the reading panel carries the same data as text),
 * ignores pointer events so nothing beneath it is blocked, and fades in only
 * once three.js has loaded. If WebGL is unavailable, the static backdrop
 * behind it remains and the page works unchanged.
 */
export function AtmosphereCanvas({
  layers,
  selected,
  budgetScale = 1,
}: {
  layers: CanvasLayer[];
  selected: number | null;
  /** Scales the particle budget and density for smaller canvases. */
  budgetScale?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<SceneHandle | null>(null);
  const selectedRef = useRef<number | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    selectedRef.current = selected;
    handleRef.current?.setSelected(selected);
  }, [selected]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host || !supportsWebGl()) return;

    const compact = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const counts = allocateParticles(
      layers.map((layer) => layer.subIndex),
      (compact ? BUDGET.compact : BUDGET.full) * budgetScale,
      PARTICLES_PER_SUBINDEX_POINT * (compact ? 0.4 : 1) * budgetScale,
    );

    let disposed = false;
    const cleanups: (() => void)[] = [];

    import("../scene/atmosphere-scene")
      .then(({ createAtmosphereScene }) => {
        if (disposed) return;
        let handle: SceneHandle;
        try {
          handle = createAtmosphereScene(canvas, {
            layers: layers.map((layer, index) => ({ form: layer.form, hex: layer.hex, count: counts[index] ?? 0 })),
            maxPixelRatio: compact ? 1.5 : 2,
            reducedMotion,
          });
        } catch {
          return; // WebGL refused: keep the static backdrop.
        }
        handleRef.current = handle;
        cleanups.push(() => handle.dispose());

        const resize = () => {
          const rect = host.getBoundingClientRect();
          handle.resize(rect.width, rect.height);
        };
        resize();
        handle.setSelected(selectedRef.current);

        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(host);
        cleanups.push(() => resizeObserver.disconnect());

        const visibility = new IntersectionObserver(([entry]) => handle.setVisible(Boolean(entry?.isIntersecting)));
        visibility.observe(host);
        cleanups.push(() => visibility.disconnect());

        const onScroll = () => {
          const rect = host.getBoundingClientRect();
          handle.setScroll(rect.height ? -rect.top / rect.height : 0);
        };
        const onPointer = (event: PointerEvent) => {
          const rect = host.getBoundingClientRect();
          const inside =
            event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
          if (!inside || (event.pointerType === "touch" && event.type === "pointerup")) {
            handle.setPointer(null);
            return;
          }
          handle.setPointer({
            x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
            y: -(((event.clientY - rect.top) / rect.height) * 2 - 1),
          });
        };
        const onLeave = () => handle.setPointer(null);
        const onContextLost = (event: Event) => {
          event.preventDefault();
          setReady(false);
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("pointermove", onPointer, { passive: true });
        window.addEventListener("pointerdown", onPointer, { passive: true });
        window.addEventListener("pointerup", onPointer, { passive: true });
        window.addEventListener("pointercancel", onLeave, { passive: true });
        document.documentElement.addEventListener("pointerleave", onLeave);
        canvas.addEventListener("webglcontextlost", onContextLost);
        cleanups.push(() => {
          window.removeEventListener("scroll", onScroll);
          window.removeEventListener("pointermove", onPointer);
          window.removeEventListener("pointerdown", onPointer);
          window.removeEventListener("pointerup", onPointer);
          window.removeEventListener("pointercancel", onLeave);
          document.documentElement.removeEventListener("pointerleave", onLeave);
          canvas.removeEventListener("webglcontextlost", onContextLost);
        });
        onScroll();
        setReady(true);
      })
      .catch(() => {
        // The chunk failed to load (offline, blocked): keep the static backdrop.
      });

    return () => {
      disposed = true;
      handleRef.current = null;
      for (const cleanup of cleanups.reverse()) cleanup();
    };
  }, [layers, budgetScale]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 -z-10 transition-opacity duration-[1600ms] ease-out",
        ready ? "opacity-100" : "opacity-0",
      )}
    >
      <canvas ref={canvasRef} className="block size-full" />
    </div>
  );
}
