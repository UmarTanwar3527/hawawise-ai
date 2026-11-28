import { describe, expect, it } from "vitest";

import { buildAtmosphereModel, type CpcbReadingSource } from "@/features/atmosphere/model";
import { allocateParticles } from "@/features/atmosphere/particles";

const subIndex = (pollutant: string, value: number, average: number, extra: Record<string, unknown> = {}) => ({
  pollutant,
  average,
  unit: pollutant === "co" ? "mg_m3" : "ug_m3",
  hoursUsed: 24,
  averagingHours: pollutant === "co" || pollutant === "o3" ? 8 : 24,
  subIndex: value,
  isLowerBound: false,
  ...extra,
});

const NOW = new Date("2026-11-28T12:30:00Z");

function source(aqi: Partial<CpcbReadingSource["aqi"]> = {}, observedAt = "2026-11-28T10:00:00Z"): CpcbReadingSource {
  return {
    areaName: "Jaipur city centre",
    station: { name: "Adarsh Nagar, Jaipur - RSPCB", distanceKm: 2.4 },
    observedAt,
    fetchedAt: "2026-11-28T12:10:00Z",
    aqi: {
      scale: "ind_cpcb",
      value: 236,
      isLowerBound: false,
      category: "poor",
      dominantPollutant: "pm25",
      calculationDetails: {
        subIndices: [subIndex("no2", 41, 42), subIndex("pm25", 236, 101), subIndex("pm10", 180, 214)],
        excluded: [{ pollutant: "so2", reason: "insufficient_hours" }],
      },
      ...aqi,
    },
  };
}

describe("buildAtmosphereModel", () => {
  it("maps stored sub-indices to layers, highest first, coloured by each sub-index's CPCB category", () => {
    const model = buildAtmosphereModel(source(), NOW);
    expect(model).not.toBeNull();
    expect(model?.layers.map((layer) => [layer.pollutant, layer.subIndex, layer.category.id, layer.form])).toEqual([
      ["pm25", 236, "poor", "fine"],
      ["pm10", 180, "moderate", "coarse"],
      ["no2", 41, "good", "gas"],
    ]);
    expect(model?.aqi).toMatchObject({ value: 236, category: { id: "poor", label: "Poor" } });
    expect(model?.excluded).toEqual([{ pollutant: "so2", label: "SO₂", reason: "not enough hours" }]);
    expect(model?.station.name).toBe("Adarsh Nagar");
    expect(model).toMatchObject({ ageMinutes: 150, isStale: false });
  });

  it("computes staleness from the reading's own time", () => {
    expect(buildAtmosphereModel(source({}, "2026-11-28T06:00:00Z"), NOW)).toMatchObject({ ageMinutes: 390, isStale: true });
  });

  it("returns null rather than drawing anything without a measured CPCB AQI", () => {
    expect(buildAtmosphereModel(null, NOW)).toBeNull();
    expect(buildAtmosphereModel(source({ scale: "uaqi" }), NOW)).toBeNull();
    expect(buildAtmosphereModel(source({ category: "unknown" }), NOW)).toBeNull();
    expect(buildAtmosphereModel(source({ calculationDetails: { nonsense: true } }), NOW)).toBeNull();
    expect(buildAtmosphereModel(source({ calculationDetails: { subIndices: [], excluded: [] } }), NOW)).toBeNull();
  });
});

describe("allocateParticles", () => {
  it("is proportional to the sub-index", () => {
    expect(allocateParticles([200, 100, 50], 100_000, 10)).toEqual([2000, 1000, 500]);
  });

  it("scales every layer by the same factor when over budget, never exceeding it", () => {
    const counts = allocateParticles([300, 100], 2000, 10);
    expect(counts).toEqual([1500, 500]);
    const tight = allocateParticles([333, 111, 7], 997, 10);
    expect(tight.reduce((sum, value) => sum + value, 0)).toBeLessThanOrEqual(997);
    expect((tight[0] ?? 0) / (tight[1] ?? 1)).toBeCloseTo(3, 1);
  });

  it("draws nothing for missing or invalid sub-indices", () => {
    expect(allocateParticles([0, -5, Number.NaN], 1000, 10)).toEqual([0, 0, 0]);
  });
});
