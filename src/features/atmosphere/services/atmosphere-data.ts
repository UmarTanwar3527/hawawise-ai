import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { NEAREST_STATION_MAX_KM } from "@/features/air-quality/constants";
import { chooseStation, haversineKm } from "@/features/air-quality/services/area-air-quality";
import { AIR_QUALITY_CACHE_TAG } from "@/features/air-quality/services/dashboard-data";
import { createSupabasePublicClient } from "@/lib/supabase/public";

import type { CpcbReadingSource } from "../model";

/** Only readings this recent are drawn; older ones leave the scene off. */
const LOOKBACK_HOURS = 24;

/**
 * The most recent stored reading with a calculated CPCB AQI from a station
 * near the area, read from storage only (never a provider call).
 *
 * The latest hour often has no AQI yet (too few pollutants or hours), so
 * this looks back up to 24 h. The caller shows the reading's own time and
 * staleness, so an older value is never presented as current. Station
 * choice reuses the dashboard rule: the nearest station with a fresh
 * reading, otherwise the nearest station with any reading.
 */
export async function getLatestCpcbReading(slug: string): Promise<CpcbReadingSource | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag(AIR_QUALITY_CACHE_TAG);

  const db = createSupabasePublicClient();
  const now = new Date();

  const [locationResult, sourceResult, stationsResult] = await Promise.all([
    db.from("locations").select("name, latitude, longitude").eq("slug", slug).maybeSingle(),
    db.from("data_sources").select("id").eq("provider", "openaq").maybeSingle(),
    db.from("locations").select("id, name, latitude, longitude").eq("location_type", "monitoring_station"),
  ]);
  if (locationResult.error) throw locationResult.error;
  if (sourceResult.error) throw sourceResult.error;
  if (stationsResult.error) throw stationsResult.error;
  const location = locationResult.data;
  const sourceId = sourceResult.data?.id;
  if (!location || !sourceId) return null;

  const nearby = stationsResult.data
    .map((station) => ({ station, distanceKm: haversineKm(location, station) }))
    .filter(({ distanceKm }) => distanceKm <= NEAREST_STATION_MAX_KM);
  if (nearby.length === 0) return null;

  const { data: readings, error } = await db
    .from("aqi_readings")
    .select(
      `location_id, observed_at, fetched_at,
       aqi_index_values!inner (aqi_scale, aqi_value, is_lower_bound, aqi_category, dominant_pollutant, calculation_details)`,
    )
    .eq("source_id", sourceId)
    .eq("data_kind", "measured")
    .eq("aqi_index_values.aqi_scale", "ind_cpcb")
    .in("location_id", nearby.map(({ station }) => station.id))
    .gte("observed_at", new Date(now.getTime() - LOOKBACK_HOURS * 3_600_000).toISOString())
    .order("observed_at", { ascending: false });
  if (error) throw error;

  const latestByStation = new Map<string, (typeof readings)[number]>();
  for (const reading of readings) {
    if (!latestByStation.has(reading.location_id)) latestByStation.set(reading.location_id, reading);
  }

  const chosen = chooseStation(
    nearby.map(({ station, distanceKm }) => ({
      stationId: station.id,
      distanceKm,
      observedAt: latestByStation.get(station.id)?.observed_at ?? null,
    })),
    now,
  );
  const reading = chosen ? latestByStation.get(chosen.stationId) : undefined;
  const station = nearby.find(({ station: s }) => s.id === chosen?.stationId)?.station;
  const aqi = reading?.aqi_index_values.find((row) => row.aqi_scale === "ind_cpcb");
  if (!chosen || !reading || !station || !aqi) return null;

  return {
    areaName: location.name,
    station: { name: station.name, distanceKm: Math.round(chosen.distanceKm * 10) / 10 },
    observedAt: reading.observed_at,
    fetchedAt: reading.fetched_at,
    aqi: {
      scale: aqi.aqi_scale,
      value: aqi.aqi_value,
      isLowerBound: aqi.is_lower_bound,
      category: aqi.aqi_category,
      dominantPollutant: aqi.dominant_pollutant,
      calculationDetails: aqi.calculation_details,
    },
  };
}
