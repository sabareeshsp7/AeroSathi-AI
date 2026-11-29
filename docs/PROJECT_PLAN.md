# AeroSathi AI Project Plan

## Product principles

AeroSathi helps urban families and communities navigate severe winter smog using measured data, clearly identified forecasts, evidence-based actions, and estimated—not guaranteed—impact. It personalizes by location, household ages, sensitivities, occupation, commute, and schedule while minimizing personal data.

## Phase 00 — Foundation (complete)

- Inspect environment and initialize npm-workspace architecture.
- Establish permanent rules, architecture, provider registry, data, and security documentation.
- Configure TypeScript, ESLint, Prettier, Vitest, CI, environment template, and secret exclusions.
- Add premium-light frontend shell, shared provenance contracts, and Azure Function health endpoint.

Exit gate: clean install plus format, lint, type-check, tests, and builds pass; no provider data or AI output is fabricated.

## Phase 01 — Design system and data contracts

- Add Tailwind CSS, shadcn/ui primitives, Lucide, application routing, error boundaries, accessibility baseline, and responsive shell.
- Define canonical location, pollutant, measurement, forecast, station, weather, provenance, freshness, uncertainty, and error contracts.
- Add TanStack Query, Zustand, IndexedDB abstraction, mock-free state fixtures, and all five UI states.
- Add Playwright smoke/accessibility setup and Static Web Apps routing configuration.

## Phase 02 — Measured air quality and dashboard

- Implement server-only CPCB/Data.gov.in and OpenAQ v3 adapters with validation, attribution, caching, timeouts, and rate budgets.
- Build location selection, current observations, station list/map, freshness indicators, source panel, and Indian-vs-other AQI labeling.
- Provide graceful provider fallback without merging incompatible indices.

## Phase 03 — Forecasts, weather, and history

- Integrate Open-Meteo air-quality forecasts, weather, and historical weather.
- Build hourly/multi-day forecast and historical analytics with model/observation labels and uncertainty disclosures.
- Add smog-persistence indicators using transparent deterministic methodology.

## Phase 04 — Family profiles and AI routine planner

- Implement local-first family protection profiles and consent controls.
- Add Azure OpenAI recommendation orchestration with structured output, citations/evidence metadata, deterministic safety rails, and configurable Gemini fallback.
- Generate personalized low-emission routines and explain impact assumptions/ranges for every recommendation.

## Phase 05 — Indoor air and sustainable commute

- Build indoor air assistant using evidence-based actions; distinguish user reports/sensors from estimates.
- Integrate current HeiGIT openrouteservice directions endpoint and build sustainable alternatives with time, emissions, and exposure estimates.
- Never claim measured indoor conditions or exact exposure without appropriate input.

## Phase 06 — What-if and environmental intelligence

- Add exposure/emissions what-if simulator with transparent equations and uncertainty.
- Integrate NASA FIRMS hotspots and explain that satellite detections do not prove local smoke causation.
- Add personal environmental impact tracking based on user-confirmed actions.

## Phase 07 — Conversation, language, alerts, and offline

- Add multilingual assistant; optionally integrate Azure Speech/Translator after approval.
- Add threshold-based pollution alerts with consent, quiet hours, deduplication, and delivery-status transparency.
- Add PWA shell and offline access to previously retrieved data; do not bulk-prefetch standard OSM tiles.

## Phase 08 — Production hardening and release

- Threat model, privacy review, dependency/license audit, load and resilience tests, accessibility audit, observability, cost budgets, and incident runbooks.
- Complete GitHub Actions deployment only after environment approval; validate Static Web Apps staging and production.
- Verify all attribution, data licenses, model disclosures, and challenge requirements end to end.

## Cross-phase definition of done

- Loading, success, empty, error, and degraded states are implemented and tested.
- Source, freshness, state, units, AQI standard, uncertainty, and attribution are visible where applicable.
- No secret reaches the browser; inputs and upstream responses are validated.
- Format, lint, type-check, unit/integration/E2E tests as applicable, and production builds pass.
- Documentation and `docs/PROGRESS.md` are updated.
