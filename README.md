# BreathBank — Personal Clean-Air Budget & Respiratory Ledger

> **Live App:** https://breathbank.vercel.app/  
> **Backend API:** https://backend-zeta-one-73.vercel.app  
> **Frontend Repo:** https://github.com/yashkumbhare27/Breath_Bank  
> **Backend Repo:** https://github.com/yashkumbhare27/breathbank-backend

BreathBank turns ambient air-quality data into an actionable daily **clean-air budget** (`µg/m³·h`), helping individuals, families, and housing societies manage respiratory exposure with on-device privacy, real-time AQI/forecasting, and verifiable impact receipts.

---

## Problem Statement Alignment & Traceability Matrix

| Requirement | Implementation | Location |
|---|---|---|
| Daily Clean-Air Budget & Exposure Ledger | PM2.5-hour ledger math, overdraft alerts, action credits | `src/core/budget/ledgerMath.ts`, `src/screens/LedgerScreen.tsx` |
| Real-Time AQI & 24h Outlook | Open-Meteo AQI & weather + geocoding providers with offline fallback | `src/core/air/provider.ts`, `src/core/air/outlook.ts` |
| Actionable Recommendations & Impact | Ranked mitigation catalog & respiratory impact models | `src/core/reco/catalog.ts`, `src/core/impact/models.ts` |
| On-Device Privacy & Data Redaction | IndexedDB local-first storage, coordinate coarsening, PII redaction | `src/store/idb.ts`, `src/core/privacy/coarsen.ts`, `src/core/privacy/redact.ts` |
| Community / Society Vault & Emergency Mode | Society leaderboard, notice drafts, emergency protocol | `src/screens/VaultScreen.tsx`, `src/screens/EmergencyScreen.tsx` |
| Multilingual & Accessible UI | English/Hindi/Marathi translations, WCAG 2.2 AA semantics & contrast | `src/i18n/translations.ts`, `docs/ACCESSIBILITY.md` |

---

## Tech Stack

- **Frontend:** React 19, TypeScript (strict+), Vite, Zustand, IndexedDB (`idb`)
- **Quality & Testing:** ESLint (`typescript-eslint`, `sonarjs`, `react-hooks`, `jsx-a11y`), Prettier, Vitest, `fast-check` property-based tests
- **Security:** CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` via `vercel.json`
- **CI/CD:** GitHub Actions (`.github/workflows/ci.yml`) + Vercel auto-deployment

---

## Getting Started

```bash
git clone https://github.com/yashkumbhare27/Breath_Bank.git
cd Breath_Bank
npm install --legacy-peer-deps
npm run dev
```

### Quality Gates

```bash
npm run typecheck      # TypeScript strict+ check (tsc --noEmit)
npm run lint           # ESLint zero-warning check
npm run test:coverage  # Vitest + fast-check + v8 coverage thresholds
npm run verify         # Runs typecheck + lint + test:coverage
npm run build          # Production build with manualChunks code splitting
```

---

## Documentation

- [Accessibility Statement (WCAG 2.2 AA)](docs/ACCESSIBILITY.md)
- [Privacy Policy (On-Device First)](docs/PRIVACY.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)
- [MIT License](LICENSE)
