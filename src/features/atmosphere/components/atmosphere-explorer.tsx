"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { ProvenanceBadge } from "@/features/air-quality/components/provenance-badge";
import { UNIT_LABELS } from "@/features/air-quality/types/aqi";
import { cn } from "@/lib/utils/cn";
import { formatAge, formatConcentration, formatTimeIst } from "@/lib/utils/format";

import type { AtmosphereLayer, AtmosphereModel, ParticleForm } from "../model";
import { AtmosphereCanvas } from "./atmosphere-canvas";
import { AqiHaze, FormGlyph } from "./atmosphere-parts";

/** General, non-medical background on each pollutant (not data). */
const POLLUTANT_NOTES: Record<AtmosphereLayer["pollutant"], string> = {
  pm25: "Fine particles 2.5 µm across or smaller, mostly from combustion (vehicles, burning, industry) and particles that form in the air.",
  pm10: "Inhalable particles 10 µm or smaller, such as road and construction dust. PM10 includes the PM2.5 fraction.",
  no2: "Nitrogen dioxide, a gas mostly from vehicle exhaust and fuel combustion.",
  so2: "Sulphur dioxide, a gas from burning sulphur-containing fuels such as coal and diesel.",
  co: "Carbon monoxide, a colourless gas from incomplete combustion, largely vehicles.",
  o3: "Ground-level ozone. It is not emitted directly but forms in sunlight from other pollutants, so it often peaks in the afternoon.",
  nh3: "Ammonia, mainly from agriculture and waste. It contributes to fine particles forming in the air.",
};

const FORM_LABELS: Record<ParticleForm, string> = {
  coarse: "drawn as large, slow motes",
  fine: "drawn as fine grains",
  gas: "drawn as small molecules",
};

/**
 * The live reading and its pollutant layers, with the particle scene behind
 * the hero. Selecting a pollutant isolates its layer in the scene; the text
 * here is always the source of truth and works without WebGL.
 */
export function AtmosphereExplorer({ model }: { model: AtmosphereModel }) {
  const [selected, setSelected] = useState<number | null>(null);
  const canvasLayers = useMemo(
    () => model.layers.map((layer) => ({ form: layer.form, hex: layer.category.hex, subIndex: layer.subIndex })),
    [model.layers],
  );
  const selectedLayer = selected === null ? null : model.layers[selected];
  const { aqi } = model;

  return (
    <>
      <AqiHaze hex={aqi.category.hex} aqi={aqi.value} />
      <AtmosphereCanvas layers={canvasLayers} selected={selected} />

      <div className="flex w-full flex-col gap-3 lg:max-w-md lg:justify-self-end">
        <section
          aria-labelledby="reading-heading"
          className="rounded-2xl border border-white/10 bg-night/85 p-5 shadow-[0_30px_80px_-40px_rgb(0_0_0/0.9)] backdrop-blur-sm sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="reading-heading" className="text-xs font-medium tracking-[0.14em] text-slate-400 uppercase">
              Latest calculated AQI
            </h2>
            <ProvenanceBadge kind="measured" />
          </div>

          <Link href="/dashboard" className="group mt-3 block rounded-lg">
            <span className="flex flex-wrap items-end gap-x-3 gap-y-2">
              <span className="text-6xl leading-none font-semibold tracking-tight text-white tabular-nums">
                {aqi.value}
                {aqi.isLowerBound ? "+" : ""}
              </span>
              <span className={cn("mb-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold", aqi.category.chipClass)}>
                {aqi.category.label}
              </span>
              {model.isStale ? (
                <Badge tone="warning" className="mb-1">
                  Stale
                </Badge>
              ) : null}
            </span>
            <span className="mt-3 block text-xs leading-5 text-slate-400">
              India AQI (CPCB), calculated by Hawa AI from {model.station.name} station, {model.station.distanceKm} km
              from {model.areaName} · hour ending {formatTimeIst(model.observedAt)} ({formatAge(model.ageMinutes)} ago)
            </span>
          </Link>
          <p className="mt-3 text-sm leading-6 text-slate-300">
            <span className="text-slate-400">CPCB health impact: </span>
            {aqi.category.healthImpact}.{" "}
            <Link href="/advisor" className="font-medium text-blue-300 underline-offset-4 hover:underline">
              Advice for you
            </Link>
          </p>

          <div className="mt-5 border-t border-white/10 pt-4">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-white">What&apos;s in this air</h3>
              <span className="text-xs text-slate-400">CPCB sub-index</span>
            </div>
            <ul className="mt-2 flex flex-col">
              {model.layers.map((layer, index) => {
                const pressed = selected === index;
                return (
                  <li key={layer.pollutant}>
                    <button
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => setSelected(pressed ? null : index)}
                      className={cn(
                        "grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1.5 rounded-lg px-2 py-2 text-left transition-colors",
                        "hover:bg-white/5 focus-visible:bg-white/5",
                        pressed && "bg-white/10 hover:bg-white/10",
                      )}
                    >
                      <FormGlyph form={layer.form} hex={layer.category.hex} />
                      <span className="min-w-0 text-sm font-medium text-white">
                        {layer.label}{" "}
                        <span className="font-normal whitespace-nowrap text-slate-400">
                          {formatConcentration(layer.average)} {UNIT_LABELS[layer.unit]} · {layer.averagingHours} h
                        </span>
                      </span>
                      <span className="text-sm font-semibold text-white tabular-nums">
                        {layer.subIndex}
                        {layer.isLowerBound ? "+" : ""}
                      </span>
                      <span className="col-span-3 h-1 overflow-hidden rounded-full bg-white/10">
                        <span
                          className={cn("block h-full rounded-full", layer.category.swatchClass)}
                          style={{ width: `${Math.max(2, Math.min(100, (layer.subIndex / 500) * 100))}%` }}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {model.excluded.length ? (
              <p className="mt-2 px-2 text-xs leading-5 text-slate-400">
                Not in this reading:{" "}
                {model.excluded.map((entry) => `${entry.label} (${entry.reason})`).join(", ")}.
              </p>
            ) : null}
          </div>

          <div aria-live="polite" className="mt-4 min-h-12 rounded-lg bg-white/5 px-3 py-2.5 text-xs leading-5 text-slate-300">
            {selectedLayer ? (
              <p>
                <span className="font-semibold text-white">{selectedLayer.label}</span>, {FORM_LABELS[selectedLayer.form]}.{" "}
                {POLLUTANT_NOTES[selectedLayer.pollutant]} Here: {formatConcentration(selectedLayer.average)}{" "}
                {UNIT_LABELS[selectedLayer.unit]} averaged over {selectedLayer.averagingHours} h ({selectedLayer.hoursUsed} h of
                data), sub-index {selectedLayer.subIndex}
                {selectedLayer.isLowerBound ? "+" : ""}, {selectedLayer.category.label}.
              </p>
            ) : (
              <p>
                Select a pollutant to isolate it in the air around you.{" "}
                <span className="hidden pointer-fine:inline">Move your cursor through the scene to look closer.</span>
                <span className="pointer-fine:hidden">Touch the scene to look closer.</span>
              </p>
            )}
          </div>
        </section>

        <p className="flex gap-2 rounded-lg bg-night/80 px-3 py-2 text-xs leading-5 text-slate-400">
          <Icon name="info" size={14} className="mt-0.5 shrink-0" />
          <span>
            About the scene: each pollutant is one particle layer. Its particle count is proportional to its CPCB
            sub-index in this reading and its colour is that sub-index&apos;s CPCB category; the haze takes the
            overall AQI category. Positions and motion are illustrative; Hawa AI has no wind or 3-D dispersion data.
          </span>
        </p>
      </div>
    </>
  );
}
