/**
 * Client-safe particle budgeting for the atmosphere scene. Kept apart from
 * model.ts so the browser bundle does not include the AQI calculator.
 */

/** Particles drawn per sub-index point at full quality. */
export const PARTICLES_PER_SUBINDEX_POINT = 40;

/**
 * Particle count per layer, proportional to each sub-index. If the total
 * would exceed `budget`, every layer is scaled by the same factor so the
 * proportions between pollutants are preserved. Counts are floored, so the
 * total never exceeds the budget.
 */
export function allocateParticles(
  subIndices: readonly number[],
  budget: number,
  perPoint: number = PARTICLES_PER_SUBINDEX_POINT,
): number[] {
  const raw = subIndices.map((value) => (Number.isFinite(value) && value > 0 ? value * perPoint : 0));
  const total = raw.reduce((sum, value) => sum + value, 0);
  const scale = total > budget && total > 0 ? Math.max(0, budget) / total : 1;
  return raw.map((value) => Math.floor(value * scale));
}
