# BreathBank — WCAG 2.2 AA Accessibility Statement

## Conformance Status

BreathBank targets **WCAG 2.2 Level AA** conformance across all screens.

## Techniques Applied

| Criterion | Technique |
|-----------|-----------|
| 1.1.1 Non-text Content | All interactive icons have `aria-label` |
| 1.3.1 Info & Relationships | Semantic HTML (`<main>`, `<section>`, `<nav>`, `role`) |
| 1.4.3 Contrast (Minimum) | High-contrast palette with 4.5:1+ ratios |
| 2.1.1 Keyboard | All controls reachable by keyboard |
| 2.4.3 Focus Order | Logical DOM order maintained |
| 3.3.1 Error Identification | Form fields paired with descriptive error messages |
| 4.1.2 Name, Role, Value | `aria-*` attributes on custom controls |

## Automated Testing

- **axe-core** via `@axe-core/react` in development mode
- **jsx-a11y** ESLint plugin enforces accessibility rules at lint time
- Property-based tests via `fast-check` validate data layer correctness

## Known Limitations

- Real-time AQI widget requires JavaScript; a static fallback text value is shown when JS is unavailable.
- Color is not the sole means of conveying information — icons and labels accompany all colour-coded indicators.

## Contact

Found an accessibility issue? Open a GitHub issue at https://github.com/yashkumbhare27/Breath_Bank/issues
