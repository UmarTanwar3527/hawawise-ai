import { calculationDetailsSchema } from "@/features/air-quality/cpcb-aqi-calculator";
import { CPCB_AQI_CATEGORIES, getCpcbAqiCategory } from "@/features/air-quality/cpcb-aqi-scale";
import { MEASURED_STALE_AFTER_HOURS } from "@/features/air-quality/constants";
import { POLLUTANT_LABELS, type CpcbAqiCategoryId } from "@/features/air-quality/types/aqi";

/**
 * Maps a stored, measured CPCB AQI reading to what the landing-page
 * atmosphere scene draws. Every number here comes from the stored
 * calculation (aqi_index_values.calculation_details); nothing is estimated.
 *
 * Scene semantics (stated next to the scene, see AtmosphereExplorer):
 *   - one particle layer per pollutant that has a CPCB sub-index;
 *   - a layer's particle count is proportional to its sub-index;
 *   - a layer's colour is the CPCB category colour of its sub-index;
 *   - particle positions and motion are illustrative (no wind or 3-D data).
 */

export type ParticleForm = "coarse" | "fine" | "gas";

type CpcbPollutant = "pm10" | "pm25" | "no2" | "so2" | "co" | "o3" | "nh3";

/** Particulate matter is drawn as matter; gases as small molecules. */
export const POLLUTANT_FORM: Record<CpcbPollutant, ParticleForm> = {
  pm10: "coarse",
  pm25: "fine",
  no2: "gas",
  so2: "gas",
  co: "gas",
  o3: "gas",
  nh3: "gas",
};

export type AtmosphereCategory = {
  id: CpcbAqiCategoryId;
  label: string;
  hex: string;
  chipClass: string;
  swatchClass: string;
};

export type AtmosphereLayer = {
  pollutant: CpcbPollutant;
  label: string;
  form: ParticleForm;
  subIndex: number;
  isLowerBound: boolean;
  /** Averaged concentration used for the sub-index, in `unit`. */
  average: number;
  unit: "ug_m3" | "mg_m3";
  averagingHours: 24 | 8;
  hoursUsed: number;
  category: AtmosphereCategory;
};

export type AtmosphereModel = {
  areaName: string;
  aqi: {
    value: number;
    isLowerBound: boolean;
    dominantPollutant: string | null;
    category: AtmosphereCategory & { healthImpact: string };
  };
  /** Highest sub-index first. */
  layers: AtmosphereLayer[];
  excluded: { pollutant: string; label: string; reason: string }[];
  station: { name: string; distanceKm: number };
  observedAt: string;
  fetchedAt: string;
  ageMinutes: number;
  isStale: boolean;
};

const EXCLUSION_REASONS: Record<string, string> = {
  no_data: "no data",
  insufficient_hours: "not enough hours",
  unit_not_supported: "unit not supported",
};

function toCategory(id: CpcbAqiCategoryId) {
  const category = CPCB_AQI_CATEGORIES.find((c) => c.id === id);
  if (!category) return null;
  return {
    id: category.id,
    label: category.label,
    hex: category.hex,
    chipClass: category.chipClass,
    swatchClass: category.swatchClass,
    healthImpact: category.healthImpact,
  };
}

/** The most recent stored station reading that has a calculated CPCB AQI. */
export type CpcbReadingSource = {
  areaName: string;
  station: { name: string; distanceKm: number };
  observedAt: string;
  fetchedAt: string;
  aqi: {
    scale: string;
    value: number;
    isLowerBound: boolean;
    category: string | null;
    dominantPollutant: string | null;
    calculationDetails: unknown;
  };
};

/**
 * Builds the scene model from a measured CPCB reading, or returns null when
 * there is no valid CPCB AQI with stored sub-indices. The caller then shows
 * an explicit unavailable state rather than an empty scene. Age and
 * staleness are computed against `now`, not taken from a cached value.
 */
export function buildAtmosphereModel(source: CpcbReadingSource | null, now: Date): AtmosphereModel | null {
  const aqi = source?.aqi;
  if (!source || !aqi || aqi.scale !== "ind_cpcb" || !aqi.category) return null;
  const category = CPCB_AQI_CATEGORIES.some((c) => c.id === aqi.category)
    ? toCategory(aqi.category as CpcbAqiCategoryId)
    : null;
  if (!category) return null;

  const details = calculationDetailsSchema.safeParse(aqi.calculationDetails);
  if (!details.success) return null;

  const layers: AtmosphereLayer[] = [];
  for (const entry of details.data.subIndices) {
    const layerCategory = getCpcbAqiCategory(entry.subIndex);
    if (!layerCategory) continue;
    layers.push({
      pollutant: entry.pollutant,
      label: POLLUTANT_LABELS[entry.pollutant],
      form: POLLUTANT_FORM[entry.pollutant],
      subIndex: entry.subIndex,
      isLowerBound: entry.isLowerBound,
      average: entry.average,
      unit: entry.unit,
      averagingHours: entry.averagingHours,
      hoursUsed: entry.hoursUsed,
      category: {
        id: layerCategory.id,
        label: layerCategory.label,
        hex: layerCategory.hex,
        chipClass: layerCategory.chipClass,
        swatchClass: layerCategory.swatchClass,
      },
    });
  }
  if (layers.length === 0) return null;
  layers.sort((a, b) => b.subIndex - a.subIndex);

  const ageMinutes = Math.max(0, Math.round((now.getTime() - Date.parse(source.observedAt)) / 60_000));
  return {
    areaName: source.areaName,
    aqi: {
      value: aqi.value,
      isLowerBound: aqi.isLowerBound,
      dominantPollutant: aqi.dominantPollutant,
      category,
    },
    layers,
    excluded: details.data.excluded.map((entry) => ({
      pollutant: entry.pollutant,
      label: POLLUTANT_LABELS[entry.pollutant],
      reason: EXCLUSION_REASONS[entry.reason] ?? entry.reason,
    })),
    station: { name: shortStationName(source.station.name), distanceKm: source.station.distanceKm },
    observedAt: source.observedAt,
    fetchedAt: source.fetchedAt,
    ageMinutes,
    isStale: ageMinutes > MEASURED_STALE_AFTER_HOURS * 60,
  };
}

/** Shortens "Adarsh Nagar, Jaipur - RSPCB" to "Adarsh Nagar". */
export function shortStationName(name: string): string {
  return name.replace(/, Jaipur - RSPCB$/, "");
}
