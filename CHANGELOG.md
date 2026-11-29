# Changelog

All notable changes to BreathBank are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- TypeScript strict+ mode (strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes)
- Zero-warning ESLint with typescript-eslint, sonarjs, react-hooks, jsx-a11y plugins
- Vitest test suite with property-based tests (fast-check) and coverage gates
- Security headers via vercel.json (CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy)
- GitHub Actions CI pipeline (typecheck → lint → test:coverage → build)
- Code splitting with Vite manualChunks (react-vendor, geo-vendor, state-vendor)
- WCAG 2.2 AA accessibility statement (docs/ACCESSIBILITY.md)
- Privacy policy (docs/PRIVACY.md)
- CONTRIBUTING guide

### Fixed
- 53 TypeScript strict-mode errors across provider, ledgerMath, catalog, MockApi, scenarios
- Cognitive complexity in VaultScreen, YouScreen (extracted sub-components)
- React hooks exhaustive-deps in WhySheet, EmergencyScreen, LedgerScreen, PlanScreen, TodayScreen
- Accessibility: label association in WhySheet hours input

### Changed
- TypeScript downgraded to ^5.8.3 for typescript-eslint compatibility
- Vite config: __dirname → import.meta.dirname
