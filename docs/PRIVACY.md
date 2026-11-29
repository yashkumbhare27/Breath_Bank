# BreathBank — Privacy Policy

## Data Storage

BreathBank is an **on-device first** application. All user data (breathing logs, goals, budget ledger entries) is stored exclusively in the browser's `IndexedDB`. No personal data is transmitted to any server unless the user explicitly opts in to cloud sync.

## Data Collected

| Data Type | Storage | Purpose |
|-----------|---------|---------|
| Breathing session logs | IndexedDB (local) | Habit tracking |
| Air quality readings | In-memory only | Real-time display |
| User goals & preferences | IndexedDB (local) | Personalised plan |
| Location (city-level only) | In-memory only | AQI lookup |

## Third-Party APIs

BreathBank fetches **public, anonymous** air-quality data from:
- `api.open-meteo.com` — weather / AQI (no account required, no PII sent)
- `air-quality-api.open-meteo.com` — air quality index (anonymous)
- `geocoding-api.open-meteo.com` — city name → coordinates (anonymous)

None of these requests include any personal identifiers.

## Your Rights

- **Access / Export:** Use the in-app export function to download your data as JSON.
- **Deletion:** Clear your browser's IndexedDB for this origin to erase all data.
- **No tracking:** No analytics, no cookies, no advertising.

## Contact

Questions? Open an issue at https://github.com/yashkumbhare27/Breath_Bank/issues
