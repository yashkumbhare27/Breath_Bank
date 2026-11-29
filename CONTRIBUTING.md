# Contributing to BreathBank

## Prerequisites
- Node.js 22+
- npm 10+

## Setup
```bash
git clone https://github.com/yashkumbhare27/Breath_Bank.git
cd Breath_Bank
npm install --legacy-peer-deps
```

## Development
```bash
npm run dev
```

## Quality Gates (must all pass before PR)
```bash
npm run verify   # typecheck + lint + test:coverage
npm run build    # production build
```

## Code Style
- TypeScript strict+ — no `any`, no non-null assertions without justification
- ESLint zero-warning policy (`--max-warnings 0`)
- Prettier for formatting (`npm run format`)
- Keep cognitive complexity ≤ 15 per function (extract sub-components if needed)

## Commit Format
```
type: short description

feat | fix | chore | docs | test | refactor
```
