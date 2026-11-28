"use client";

import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { ProvenanceBadge } from "@/features/air-quality/components/provenance-badge";
import { UNIT_LABELS } from "@/features/air-quality/types/aqi";
import { cn } from "@/lib/utils/cn";
import { formatAge, formatConcentration, formatTimeIst } from "@/lib/utils/format";

import type { AtmosphereModel } from "../model";
import { AtmosphereCanvas } from "./atmosphere-canvas";
import { AqiHaze, FormGlyph } from "./atmosphere-parts";

/**
 * Dashboard band: the selected area's latest calculated CPCB AQI drawn as
 * the particle scene, with a compact readout. Switching area re-renders it
 * from that area's data. With no calculated AQI, the scene stays off.
 */
export function AtmosphereBand({ model, areaName }: { model: AtmosphereModel | null; areaName: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const canvasLayers = useMemo(
    () => (model?.layers ?? []).map((layer) => ({ form: layer.form, hex: layer.category.hex, subIndex: layer.subIndex })),
    [model],
  );
  const selectedLayer = model && selected !== null ? model.layers[selected] : null;

  return (
    <section
      aria-labelledby="atmosphere-heading"
      className="relative isolate overflow-hidden rounded-card border border-line bg-night text-white"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-30 bg-[radial-gradient(ellipse_70%_80%_at_80%_100%,rgb(37_99_235/0.14),transparent_70%)]"
      />
      {model ? (
        <>
          <AqiHaze hex={model.aqi.category.hex} aqi={model.aqi.value} position="75% 100%" />
          <AtmosphereCanvas layers={canvasLayers} selected={selected} budgetScale={0.7} />
        </>
      ) : null}
      {/* Keeps the readout legible over the particles. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-[5] bg-linear-to-b from-night/80 via-night/30 to-night/80 sm:bg-linear-to-r sm:from-night/90 sm:via-night/35 sm:to-transparent"
      />

      <div className="flex min-h-72 flex-col justify-between gap-8 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id="atmosphere-heading" className="text-xs font-medium tracking-[0.14em] text-slate-400 uppercase">
            The air around {areaName}
          </h2>
          {model ? <ProvenanceBadge kind="measured" /> : null}
        </div>

        {model ? (
          <div>
            <p className="flex flex-wrap items-end gap-x-3 gap-y-2">
              <span className="text-5xl leading-none font-semibold tracking-tight tabular-nums sm:text-6xl">
                {model.aqi.value}
                {model.aqi.isLowerBound ? "+" : ""}
              </span>
              <span className={cn("mb-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold", model.aqi.category.chipClass)}>
                {model.aqi.category.label}
              </span>
              {model.isStale ? (
                <Badge tone="warning" className="mb-1">
                  Stale
                </Badge>
              ) : null}
            </p>
            <p className="mt-3 max-w-lg text-xs leading-5 text-slate-400">
              Latest calculated AQI · India AQI (CPCB), calculated by Hawa AI from {model.station.name} station,{" "}
              {model.station.distanceKm} km away · hour ending {formatTimeIst(model.observedAt)} (
              {formatAge(model.ageMinutes)} ago)
            </p>
          </div>
        ) : (
          <div className="max-w-md">
            <p className="text-lg font-medium">No calculated AQI for this area in the last 24 hours.</p>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              The air scene stays off rather than drawing without data. Measurements below are unaffected.
            </p>
          </div>
        )}

        {model ? (
          <div className="flex flex-col gap-3">
            <div role="group" aria-label="Isolate a pollutant layer" className="flex flex-wrap items-center gap-2">
              {model.layers.map((layer, index) => {
                const pressed = selected === index;
                return (
                  <button
                    key={layer.pollutant}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setSelected(pressed ? null : index)}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-full border border-white/15 bg-night/70 px-3 text-sm font-medium transition-colors hover:bg-white/10",
                      pressed && "border-white/45 bg-white/15 hover:bg-white/15",
                    )}
                  >
                    <FormGlyph form={layer.form} hex={layer.category.hex} />
                    {layer.label}
                    <span className="font-normal text-slate-400 tabular-nums">
                      {layer.subIndex}
                      {layer.isLowerBound ? "+" : ""}
                    </span>
                  </button>
                );
              })}
            </div>
            <p aria-live="polite" className="max-w-2xl self-start rounded-lg bg-night/75 px-3 py-2 text-xs leading-5 text-slate-400">
              {selectedLayer ? (
                <>
                  <span className="font-semibold text-white">{selectedLayer.label}</span>:{" "}
                  {formatConcentration(selectedLayer.average)} {UNIT_LABELS[selectedLayer.unit]} averaged over{" "}
                  {selectedLayer.averagingHours} h, sub-index {selectedLayer.subIndex}
                  {selectedLayer.isLowerBound ? "+" : ""} ({selectedLayer.category.label}).{" "}
                </>
              ) : null}
              Numbers are CPCB sub-indices. Each pollutant&apos;s particle count is proportional to its sub-index and
              coloured by its CPCB category. Motion is illustrative; there is no wind data.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
