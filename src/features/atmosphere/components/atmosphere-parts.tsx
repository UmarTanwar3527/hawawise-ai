import type { ParticleForm } from "../model";

/** Legend glyph matching how each particle form is drawn in the scene. */
export function FormGlyph({ form, hex }: { form: ParticleForm; hex: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0" style={{ color: hex }}>
      {form === "coarse" ? <circle cx="8" cy="8" r="6" fill="currentColor" opacity="0.55" /> : null}
      {form === "fine" ? <circle cx="8" cy="8" r="3" fill="currentColor" /> : null}
      {form === "gas" ? (
        <>
          <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="8" cy="8" r="1.6" fill="currentColor" />
        </>
      ) : null}
    </svg>
  );
}

/** Two-digit hex alpha for the haze: 0x1a at AQI 0 up to 0x59 at 500. */
function hazeAlpha(aqi: number): string {
  const share = Math.min(Math.max(aqi, 0), 500) / 500;
  return Math.round(0x1a + share * (0x59 - 0x1a)).toString(16).padStart(2, "0");
}

/** Haze in the overall AQI category colour, denser as the AQI rises. */
export function AqiHaze({ hex, aqi, position = "60% 100%" }: { hex: string; aqi: number; position?: string }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-20"
      style={{
        backgroundImage: `radial-gradient(ellipse 90% 60% at ${position}, ${hex}${hazeAlpha(aqi)}, transparent 75%)`,
      }}
    />
  );
}
