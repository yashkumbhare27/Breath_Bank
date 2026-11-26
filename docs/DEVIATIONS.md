# BreathBank Deviations & Environment Notes

1. **Server-Side Gemini Proxy (`/api/ai/teller`, `/api/ai/outlook`)**:
   - Instead of placing `GEMINI_API_KEY` inside a client-side `cloudAdapter.dev.ts`, AI Studio security architecture runs `@google/genai` strictly server-side inside `server.ts`.
   - The client `core/ai/router.ts` first attempts Chrome Built-in AI (`LanguageModel` / `window.ai`) on-device; if unavailable and cloud consent is enabled, it calls `/api/ai/teller` with an **anonymized** air/budget summary (server rejects any request containing `name`, `conditions`, `photo`, `ledger`, or `profile` keys); if offline or declined, it uses the deterministic rules engine.

2. **Map Module (`EarthProvider`)**:
   - `3D Explore` (CesiumJS + Google Photorealistic 3D Tiles) and `Satellite Fallback` (Google Maps JS API) activate when `VITE_GOOGLE_MAPS_API_KEY` and WebGL2 are present.
   - In mock/offline environments or Strict Privacy Mode (default), `StaticHexProvider` renders an interactive pan/zoom H3 hex neighborhood grid via `h3-js` and HTML5 Canvas with zero external network calls.

3. **PWA Service Worker**:
   - Implemented via a clean zero-conflict `public/sw.js` and `public/manifest.webmanifest` directly compatible with Vite 8 without `vite-plugin-pwa` peer-dependency conflicts.
