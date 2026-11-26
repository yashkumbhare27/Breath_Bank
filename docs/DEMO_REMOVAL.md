# BreathBank Demo Data & Simulation Removal Audit (`STEP 0`)

Audit performed before converting BreathBank from a demo prototype to a real, working production application (Real Mode default, Demo Mode opt-in only under `src/demo/`).

---

## 1. Hard-coded People, Household Data, and Society Names
| File | Location / Lines | What Was Hard-coded | Planned Fix |
| :--- | :--- | :--- | :--- |
| `src/store/useAppStore.ts` | L21–127 | `DEMO_HOUSEHOLD_PCMC` (`Maya` 3y asthma, `Grandpa` 71y COPD, `Priya` 32y metro, `Aarav` 34y car runner; `Pimpri-Chinchwad`, `Greenwood Residency`), `ALT_HOUSEHOLD_DELHI` (`Kabir` 9y, `Meera` 29y; `Delhi · Rohini`, `Sector 9 RWA`) | Move strictly to `src/demo/fixtures.ts`. Real mode starts with `household = null` / `members = []` and launches onboarding. |
| `src/components/TellerOrb.tsx` | L149, L184 | Preset question `'Can Maya play outside at 5 pm?'` and fallback `'Maya'` | Generate suggestion chips and placeholder text dynamically from active member name, live cleanest window, and real state. |
| `src/screens/VaultScreen.tsx` | L26, L113 | Fallback society `'Greenwood Residency'`, `'Greenwood Clean-Air Volunteer'`, placeholder `'PCMC202'` | Remove fallback preset society strings; use user-entered society or empty state / Personal Mode when unconfigured. |
| `src/screens/YouScreen.tsx` | L206 | Explanation mode label `'Grandparent (simple)'` (acceptable mode name, though audit noted) -> rename cleanly to `'Simple (large print)'` or `'Simple view'` if needed | Clarify label as `'Simple large print'`. |
| `src/core/engine.test.ts` | L16–55, L155, L159, L173–174 | Test fixtures using `Maya`, `Aarav`, `Grandpa`, `Pimpri-Chinchwad`, `Greenwood Residency` | Replace unit-test fixture names with neutral generic test subjects (`Child Subject`, `Adult Subject`, `Senior Subject`) so preset names exist ONLY inside `src/demo/`. |

---

## 2. Literal Numbers Rendered in the UI or Returned Without Calculation
| File | Location / Lines | Literal Numbers | Planned Fix |
| :--- | :--- | :--- | :--- |
| `src/store/useAppStore.ts` | L149, L160, L221 | `INITIAL_HABITS` with `18.4`, `24.2`; initial `streakDays: 6` | Start habits empty and `streakDays: 0` computed strictly from stored `dailyLedgers`. |
| `src/screens/OnboardingScreen.tsx` | L297 | `<BreathRing ... savedUg={18.4} />` plus simulated preview AQI `36` | Compute step-6 preview strictly from real `computeAllowance(draftMember)` and live fetched `snapshot` (or honest pending state if location not fetched yet). |
| `src/screens/LensScreen.tsx` | L203 | `savePlanAsHabit(selectedMemberId, f.label, 14.2, 0)` | Compute actual ug saving dynamically via `impact/models.ts` from selected member + live `snapshot.current.pm25` + selected indoor/outdoor condition. |
| `src/core/api/MockApi.ts` | L95–101, L128–132, L145 | `14280`, `184.6`, `312` households, `482900`, `6420`, `48200`, `43910`, `39400`, `31850`, `28120`, `0.74` goal progress | Move `MockApi` strictly into `src/demo/`. Real Vault uses Personal Mode (summed from local IDB ledger) or live backend `/api/v1/vault/*`. |
| `src/core/budget/ledgerMath.ts` | L159, L168, L173, L232, L238, L292, L347–354 | Synthetic `morning` (`06:00`), `outdoor` (`08:30`), accepted reco (`14:00`), hardcoded weekly factors `[0.88, 1.05, 0.96, 1.12, 0.91, 0.84, 1.0]` | Replace synthetic entries with real event-created ledger entries (`Planned` vs `Logged`), real-time `usedSoFar` clock integration, and true 7-day sums from stored IDB ledger days. |
| `src/core/reco/catalog.ts` | L37–38, L45, L57–58, L64, L102, L108, L232, L278 | Hardcoded `hourly[8]`, `hourly[14]`, `hourly[10]`, text `'14:00–16:00'`, `'08:00'`, and constants `'18'` / `'14'` | Read dynamic `bestWindow` and `worstWindow` hours from `buildOutlookFromSnapshot(snapshot)` and document physical assumptions cleanly in `constants.ts` / `WhyPayload`. |
| `src/core/air/scenarios.ts` | L24–142 | Hardcoded 5 scenarios (`pm25Mean: 7, 25, 60, 150, 250`), `DIURNAL_FACTORS`, `currentHour = 8`, hardcoded `06:00–09:30` & `20:00–23:00` inversion windows | Move `DEMO_LOCATIONS`, `SCENARIO_SPECS`, and `buildScenarioSnapshot` to `src/demo/`. Implement dynamic `buildOutlookFromSnapshot` reading actual hourly PM2.5 + wind + BLH peaks/troughs. |
| `src/components/HexMapCanvas.tsx` | L24–45 | Hardcoded 19 synthetic hex offsets with fake multiplier `basePm * (0.85 + ((idx * 13) % 30) / 100)` and fake route `'Home to commute'` | Render real user H3 cell concentration from live snapshot and real backend/demo neighbor cells when available; show clean single-cell Personal view when offline/personal mode. |
| `src/components/DayRibbon.tsx` | L18, L66–70, L108 | Hardcoded copy `'Morning inversion peaks around 08:00; cleanest ventilation window opens around 14:00'`, `'Move to 14:00'`, hardcoded hour checks `hr === 8 || hr === 21`, `hr >= 13 && hr <= 16` | Compute peak/clean hours dynamically from live hourly snapshot via `buildOutlookFromSnapshot(snapshot)`. |

---

## 3. Mock / Fixture / Sample Imports Used in Normal Render Paths
| File | Location | Mock/Sample Import | Planned Fix |
| :--- | :--- | :--- | :--- |
| `src/store/useAppStore.ts` | Top-level | Imports `buildScenarioSnapshot` & `DEMO_LOCATIONS` from `core/air/scenarios`, `MockApi` as default API client, pre-seeds `DEMO_HOUSEHOLD_PCMC` & `INITIAL_*` | Default real mode uses `DirectOpenMeteoProvider` / `LiveApiProvider` with empty initial DB. Move scenario/mock imports to `src/demo/` loaded only when `demoMode === true`. |
| `src/core/api/client.ts` | `api` singleton | Instantiates `MockApi` by default instead of `LiveApi` / Personal Mode | Route real mode through `LiveApi` when `VITE_API_BASE_URL` is configured, else Personal Mode / `DirectOpenMeteo`. Load `MockApi` only inside Demo Mode. |
| `src/screens/OnboardingScreen.tsx` | L5 | Uses `DEMO_LOCATIONS` for location picker | Replace with Browser Geolocation API + Open-Meteo Geocoding search (`https://geocoding-api.open-meteo.com/v1/search`). |
| `src/screens/LedgerScreen.tsx` / `TodayScreen.tsx` / `PlanScreen.tsx` / `TellerOrb.tsx` | Imports of `buildDeterministicOutlook` from `scenarios.ts` | Coupled to `scenarios.ts` sample data | Extract `buildOutlookFromSnapshot` into neutral `src/core/air/outlook.ts` with zero scenario/sample dependencies. |

---

## 4. `Math.random`, `setTimeout`, or `setInterval` Used to Fake Loading, Updates, or Replies
| File | Location / Lines | Usage Found | Legitimate vs Fake | Planned Fix |
| :--- | :--- | :--- | :--- | :--- |
| `src/screens/VaultScreen.tsx` | L99 | `setTimeout(..., 250)` + `isAnalyzing` state simulating AI haze photo analysis | **Fake loading simulation** -> Replace with real `<input type="file" accept="image/*" />` / camera photo & real Chrome Multimodal Prompt API / honest manual source tagging. |
| `src/components/HexMapCanvas.tsx` | L40 | `setInterval` updating `flyOffset` every 450ms for ambient wind particles | UI ambient visual motion (non-data), kept gentle or driven cleanly without fake cell math. |
| `src/app/LaptopShell.tsx` | L228 | `setTimeout(..., 450)` for long-press hidden Demo Drawer | Replace hidden long-press gesture for demo drawer with explicit opt-in Demo Mode toggle in Settings (`YouScreen`) + top Demo banner when active. |
| `src/core/privacy/outboundLog.ts` | L11 | `Math.random().toString(36)` for unique log ID | ID generator only (replace with `crypto.randomUUID?.() ?? ...` for cleanliness). |
| `src/screens/TodayScreen.tsx`, `PlanScreen.tsx`, `LedgerScreen.tsx`, `LensScreen.tsx`, `OutboxScreen.tsx` | Short UI toast auto-dismiss (`750ms`–`3000ms`) | Ephemeral UI toast dismissal after real user action — **legitimate UI feedback**, not fake data/loading. | Keep short UI toast clearers only where genuinely dismissing real confirmation banners. |

---

## 5. Pre-written Chat Messages, Drafts, Notifications, Ledger Entries, Timeline Blocks, and Suggestion Chips
| File | Location | Pre-written Content | Planned Fix |
| :--- | :--- | :--- | :--- |
| `src/store/useAppStore.ts` | L144–188, L222–245 | `INITIAL_HABITS`, `INITIAL_DRAFTS` (`Blossom Public School Coordinator`, `Greenwood Residency Committee`), `INITIAL_PRIVACY_LOG`, `acceptedRecoIds: ['R05']`, `pledges: [...]` | Real mode starts with `habits: []`, `drafts: []`, `acceptedRecoIds: []`, `chatMessages: []`, empty `dailyLedgers`, `pledges` unchecked, `privacyLog: []`. |
| `src/components/TellerOrb.tsx` | L149, L181–186 | Hardcoded default question `'Can Maya play outside at 5 pm?'` and hardcoded suggestion chips | Dynamic chips derived from selected member name, live cleanest/worst windows (`outlook`), and active conditions. Chat starts empty until user asks. |
| `src/core/budget/ledgerMath.ts` | L21–35 | `DEFAULT_PLAN_BLOCKS` used regardless of member's onboarding schedule | Add `buildPlanBlocksForMember(member, household, outlook)` built from member's real commute hours, school/work hours, outdoor habits, cooking fuel, and window habits. |

---

## 6. Stock Images or Canned Outputs Used as Real Analysis Results
| File | Location | Fake Analysis / Canned Findings | Planned Fix |
| :--- | :--- | :--- | :--- |
| `src/screens/LensScreen.tsx` | L16–71, L118–215 | SVG `<rect>`/`<circle>` mock camera viewfinder + canned `findings` array (`Morning street dust`, `Sunlit afternoon breeze`, `Unsealed door threshold`, etc.) with fake `14.2 ug` saved | Support live webcam stream (`getUserMedia`) AND real user-uploaded photo (`<input type="file" accept="image/*" />`) rendered in-preview. Run real on-device multimodal Prompt API analysis when available; otherwise show honest unsupported status + manual environment checklist inputs that compute real savings via `impact/models.ts`. |
| `src/screens/VaultScreen.tsx` | L93–122 | `handleMockHazePhoto` analyzing a nonexistent photo with `setTimeout` | Replace with real photo upload/camera attachment and user-selected source tagging (leaf burning / construction dust / roadside smoke / diesel idling) recorded honestly with coarse cell + timestamp. |

---

_Status: All items fixed and verified. Preset demo fixtures live strictly under `src/demo/` and load only when Demo Mode is explicitly toggled; Real Mode starts empty, fetches live Open-Meteo data, computes real member/clock/ledger values, operates Vault in Personal Mode unless a community backend is configured, and passes automated tests._
