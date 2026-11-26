# BreathBank Assumptions & Constants

All numerical modeling runs deterministically in the client TypeScript engine (`src/core/budget/`, `src/core/impact/`). No LLM ever computes or invents numbers.

## Air Quality Standard
- **US EPA PM2.5 24h Breakpoints (2024 revision)**:
  - `0.0 – 9.0 µg/m³` → AQI `0 – 50` (Fresh)
  - `9.1 – 35.4 µg/m³` → AQI `51 – 100` (Fair)
  - `35.5 – 125.4 µg/m³` → AQI `101 – 200` (Hazy; 101–150 Moderate-Sensitive, 151–200 Unhealthy)
  - `125.5 – 225.4 µg/m³` → AQI `201 – 300` (Smog / Very Unhealthy)
  - `225.5 – 500.4 µg/m³` → AQI `301 – 500` (Severe / Hazardous)

## Allowance & Exposure Model
- `C_guideline`: **15 µg/m³** — WHO 2021 24-hour PM2.5 air quality guideline.
- `V_day` (m³/day starting defaults, `TODO-source` refine with ICRP/EPA age-specific inhalation tables):
  - Child 0–5: `6 m³/day`
  - Child 6–12: `9 m³/day`
  - Teen 13–17: `12 m³/day`
  - Adult 18–64: `13 m³/day`
  - Senior 65+: `11 m³/day`
- `s_person`: Non-clinical planning multiplier (`1.0` baseline; `0.7` asthma/heart; `0.6` COPD; `0.85` age <6 or >65 or pregnancy; floored at `0.4`).
- `VE` (minute/hourly ventilation in m³/h, `TODO-source`): Adult rest `0.5`, light `1.0`, brisk `1.8`, intense `3.0`; Child (3y) rest `0.25`, play `0.8`.
- **Indoor Steady-State Single-Zone Model**: `C_in = (a * P * C_out) / (a + k + CADR / Volume)`
  - `a`: Air exchange per hour (`0.5` windows closed, `3.0` windows open)
  - `P`: Penetration factor (`0.8`)
  - `k`: Deposition rate (`0.2 / h`)
- **Uncertainty Ranges**: Calculated by perturbing `P` (`±0.12`), `a` (`±20%`), `VE` (`±15%`), and mask fit factor (`N95` `0.15–0.35`, `surgical` `0.55–0.85`).
- **Disclaimer**: BreathBank is an informational planning tool, not a clinical or medical device.
