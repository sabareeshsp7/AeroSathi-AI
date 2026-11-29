# Progress

Last updated: 2026-11-29

| Phase                                 | Status               | Notes                                                                                                                                             |
| ------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00 — Foundation                       | Complete             | Monorepo, permanent rules, architecture/provider/data/security docs, tooling, CI, frontend shell, contracts, and API health endpoint established. |
| 01 — Design system and contracts      | Frontend implemented | Landing, workspace navigation, location preference, notifications entry, UI primitives, and integration-pending pages.                            |
| 02 — Measured air quality             | Backend implemented  | Provider adapters, normalized API, and fallback. Public live smoke passed and Phase 04 connects the UI. Credentialed checks remain pending.       |
| 03 — Environmental intelligence       | Engine implemented   | Deterministic AQI, scheduling, exposure proxy, advisories, smog indicators, and confidence. See [methodology](ENVIRONMENTAL_INTELLIGENCE.md).     |
| 04 — Environmental dashboard          | Complete             | Real API integration, location search, charts, station map and comparison, and desktop/mobile browser checks.                                     |
| 05 — Household personalization        | Implemented          | Local onboarding, household management, planning advisories, and revocable cloud AI preference.                                                   |
| 06 — Grounded environmental AI        | Implemented          | Local RAG, validated action selection, provider fallback, and conversation UI. Cloud access requires a configured gateway and credentials.        |
| 07 — Routine and indoor guidance      | Implemented          | Editable routine drafts, forecast proxy comparisons, indoor guidance and purifier sizing.                                                         |
| 08 — Commute and What-If Simulator    | Implemented          | Manual comparisons, authorized route lookup, six scenarios, and separate emissions and exposure estimates.                                        |
| 09 — Regional intelligence and impact | Implemented          | Smog Intelligence, FIRMS integration, Data Trust, completed activity tracking, and opt-in community counts.                                       |
| 10 — Alerts, accessibility, and PWA   | Implemented          | Running-app alerts, four locales, browser speech, installable shell, and validated offline city snapshots.                                        |

## Phase 04 dashboard

Implemented the Phase 04 dashboard requested for this milestone. The workspace connects to the Phase 02 API using TanStack Query and uses Phase 03 forecasting and AQI logic. Features include location search and optional device location, current air quality and weather, forecasts, lower-pollution windows, Leaflet station markers, station comparison, and paginated sensor history. The profile and AI planner from the original roadmap remain pending.

OpenAQ credentials are required for station discovery, comparison, history, and indicative Indian AQI. A public Open-Meteo fallback provides explicitly labeled model estimates and US-scale AQI when available. The CPCB pollutant feed does not supply enough metadata for an official index.

## Phase 05 household personalization

My Family includes a three-step onboarding and editing wizard, household and member planning summaries, and profile removal. My Family and Settings both expose local data deletion and consent preferences. The shared contracts validate the profile, weekly activity recurrence and fixed-time overlap, and a minimized cloud payload. IndexedDB retains profiles locally. Cloud AI invocation, clinical scoring, and live personalized advice remain outside this phase. See [household profile privacy](SECURITY.md#household-profile-privacy).

## Phase 06 grounded environmental AI

The assistant and planner now require an Azure OpenAI answer on protected routes. Azure receives the question and validated evidence and returns prose with structured evidence references. The browser displays an availability error when generation fails. Household sharing remains separately consented.

Regression tests exercise the Azure SDK request and response handling with intercepted HTTP, validate planner forecast-window boundaries, and verify that locally rejected prompts preserve the provider budget. Browser tests pin optional integration flags to reproduce the same unavailable states across local machines and CI.

The assistant, routine planner, and indoor guidance screens use verified references and environmental context. The protected provider path validates every selected action, citation, fact and timing reference. Public rule-based endpoints remain available when cloud AI is off or unavailable. See [grounded AI](GROUNDED_AI.md) for configuration, privacy, and deployment requirements. The live Azure and Gemini credentials and authenticated browser gateway are still required for live cloud verification.

The chat router preserves the user's normalized intent and uses it to scope the evidence and action catalog. AQI interpretation uses the evidence's own index standard and freshness.

## Phase 07 routine and indoor guidance

See [routine and indoor guidance](ROUTINE_AND_INDOOR.md) for forecast eligibility, exposure proxy calculations, room sizing, privacy and limitations. Both tools link to the citation-backed explanation workflow.

## Phase 08 commute and What-If Simulator

Smart Commute and What-If are implemented with manual trip comparisons, authorized HeiGIT routing, versioned UK proxy emission factors, separate forecast exposure comparisons, and optional citation-backed explanations. Routing and cloud explanation require configured credentials and an authenticated gateway. See [commute and simulator](COMMUTE_AND_SIMULATOR.md).

## Phase 09 regional intelligence and impact tracking

Smog Intelligence, Data Trust, the local completed-activity tracker and opt-in community aggregates are implemented. Live FIRMS requires a free key and a configured authenticated gateway. The community aggregate currently uses in-process storage. See [advanced intelligence](ADVANCED_INTELLIGENCE.md).

## Phase 10 alerts, accessibility, language, and offline support

See [Phase 10](PHASE_10.md) for supported locales, grounded translations, alert thresholds, quiet hours, browser compatibility, and offline data limits.

## Phase 11 full verification

Audited locally. The final verification recorded 105 Vitest and 34 Playwright passes, including a live public Open-Meteo smoke check. Credentialed providers, cloud gateway controls and public release gates remain open. See the [test report and traceability matrix](TEST_REPORT.md).

## Phase 12 release preparation and demonstration

The Vercel release now includes a Node API adapter for the existing validated environmental and AI services. Protected AI, satellite, and routing routes require a reviewer session. Provider credentials are set on the Vercel server. The community aggregate is process-local and can reset between server instances.

Prepared an approval-gated release for linked Azure Static Web Apps and Functions, a separate illustrative demo, operator guides, and the [Challenge 06 presentation](DEMO_SCRIPT.md). Deployment and connected reviewer authentication remain unverified on Azure. See [deployment and rollback](DEPLOYMENT.md).

Local verification on 2026-11-29 passed formatting, lint, workspace type checks, all production builds, package dependency checks, the packaged health handler smoke test, 107 Vitest cases (including live public Open-Meteo), and 36 production-mode Playwright cases. The two credentialed measured-provider tests were gated. npm audit reported zero known vulnerabilities. The Functions SDK ran the package smoke in test mode because Core Tools was unavailable. No cloud resources were created and the release workflow was not dispatched.

## Phase 00 acceptance checklist

- [x] Repository and Node/npm environment inspected.
- [x] npm workspace structure initialized.
- [x] Architecture and permanent development rules documented.
- [x] Official provider documentation, authentication, limitations, attribution, and environment variables registered.
- [x] Data-state semantics and security baseline documented.
- [x] TypeScript, ESLint, Prettier, Vitest, and CI configured.
- [x] Minimal premium-light frontend without fabricated measurements.
- [x] Shared Zod provenance contract and Azure Function `/api/health` foundation.
- [x] Format, lint, type-check, tests, and builds verified.

Verification on 2026-11-28: `npm run validate` passed; 3 test files / 3 tests passed; API, web, and contracts builds passed; `npm audit` reported 0 vulnerabilities.

## Deferred intentionally

The Phase 01 frontend uses CSS design tokens and native controls. The broader project-plan items for canonical domain contracts, Tailwind/shadcn and Lucide, server state, IndexedDB, Playwright, and deployment routing configuration remain pending.

No air-quality integrations, maps, forecasts, AI generation, profiles, PWA service worker, alerts, Azure provisioning, or advanced product UI are implemented in Phase 00.

## Known external blockers

- Provider API keys and Azure model deployment details are not configured.
- Azure subscription/region, approved model deployment, budgets, Static Web App, and production security contact require owner decisions.
- DevRelay community/hackathon research could not run because the MLH account is not connected; no community evidence was fabricated.
- Local Node is 22.12.0. The current TypeScript ESLint transitive graph recommends Node 22.13+ (or 20.19+/24+); validation passes locally, and CI's moving Node 22 runtime should satisfy it, but local Node should be upgraded before routine development.
- The user-level npm registry is configured with plaintext `http://registry.npmjs.org/`. Installs/audits in Phase 00 explicitly overrode it to HTTPS; the owner should correct the global/user npm configuration outside this repository.
