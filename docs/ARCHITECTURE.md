# AeroSathi AI Architecture

## Phase 12 deployment design

React/Vite serves the shell and routes through Azure Static Web Apps Standard. An independently deployed Azure Functions v4 Linux Flex Consumption app runs Node.js 22 and owns server configuration, environmental API adapters, and grounded AI. The linked frontend proxies same-origin `/api` requests. The release workflow builds from the root npm lockfile and packages the API with compiled contracts and production dependencies so the target does not depend on workspace links or frontend tools.

Public data and rule-based AI routes are separate from invite-only cloud AI, FIRMS, and routing. Function-key authorization is the default. The opt-in reviewer path requires a verified Static Web Apps linked authentication boundary and checks reviewer roles at both route and handler. Browser bundles contain only public flags; Functions app settings own credentials. Household profiles stay in browser IndexedDB until explicitly minimized for an authorized request. A service worker stores the shell and separately bounded public data snapshots. The standalone `/demo` page uses fictional inputs without mutating live state or sending requests.

See [deployment and rollback](DEPLOYMENT.md) for the trust conditions and environment setup. Later sections describe the original design baseline.

## Phase 00 baseline

```text
Browser / PWA (apps/web)
  |  only normalized, provenance-rich contracts
  v
Azure Static Web Apps /api
  v
Azure Functions BFF (apps/api)
  |-- measured AQ: CPCB/Data.gov.in, OpenAQ v3
  |-- forecasts: Open-Meteo air quality + weather
  |-- maps/routes/fire: OSM, openrouteservice, NASA FIRMS
  `-- recommendations: Azure OpenAI primary, Gemini fallback

Shared boundary schemas (packages/contracts)
```

Phase 00 implements only the web shell, shared provenance/health contracts, and `/api/health`. Provider adapters, AI calls, persistence, maps, and product features are deliberately deferred.

## Architecture decisions

1. **npm workspaces, not a framework-specific monorepo tool.** Three workspaces are sufficient and reduce installation, caching, and maintenance overhead during the hackathon.
2. **Backend-for-frontend security boundary.** The browser calls only `/api`. Azure Functions owns secrets, upstream allowlists, validation, caching, retries, rate limiting, AI orchestration, and normalized errors.
3. **Provider adapters behind canonical contracts.** Each adapter preserves raw provider semantics while mapping to a canonical envelope. Zod validates both upstream ingress and API egress. Contract drift degrades one source rather than corrupting the dashboard.
4. **Provenance is domain data.** Every environmental datum carries state (`observed`, `forecast`, `estimated`, `cached`, `unavailable`), provider, source URL, retrieval time, effective time, units, index standard, and limitations. “Live” is never used as an unqualified data state.
5. **No AQI conversion by implication.** Pollutant concentration and each provider's named AQI standard remain distinct. Indian AQI is computed or displayed only when the CPCB method and required inputs are explicitly satisfied.
6. **Azure OpenAI primary, Gemini explicit fallback.** A server-side strategy selects Azure OpenAI by default. Fallback is configuration-controlled, auditable, timeout-bounded, and visibly disclosed; deterministic safety rules remain outside model output.
7. **Local-first resilience with bounded staleness.** TanStack Query will own server state; IndexedDB will retain validated responses for offline use. Cached data keeps original provenance plus cache age and is never presented as current.
8. **Privacy-minimizing profiles.** Zustand will hold UI/session state. Sensitive household details remain local by default; server requests receive only fields needed for the current recommendation.
9. **Premium light and accessible UI.** Design tokens will be implemented through Tailwind/shadcn in Phase 01. Every screen specifies loading, success, empty, error, and degraded presentations.
10. **Cost-aware serverless deployment.** Azure Static Web Apps and managed Functions are the deployment target. No resource creation is automated without approval; caching and provider budgets limit calls.

## Planned module boundaries

```text
apps/web/src/
  app/ components/ features/ hooks/ lib/ routes/ stores/ styles/
apps/api/src/
  functions/ adapters/ ai/ cache/ domain/ middleware/ observability/
packages/contracts/src/
  air-quality/ forecast/ profile/ recommendations/ routing/ shared/
```

## Request and failure flow

1. Client sends a validated, minimal request to `/api`.
2. Function applies correlation ID, rate limit, input validation, timeout, and provider budget.
3. Adapter calls an allowlisted HTTPS endpoint and validates the response.
4. Domain service normalizes units and attaches provenance without changing AQI standards.
5. A successful response is cacheable according to provider and data-type policy.
6. On upstream failure, the API may return valid cached data labeled `cached`; otherwise it returns `unavailable` with a safe error code. It never synthesizes a measurement.

## Testing and delivery

- Unit: contracts, transformations, impact calculations, safety rules, and provider fixtures.
- Integration: Function handlers and adapter error/degraded paths using recorded, license-compliant fixtures.
- Component: accessibility and all five UI states.
- End-to-end: critical profile, dashboard, routine, commute, offline, and alert journeys with Playwright.
- CI: format check, lint, type-check, Vitest, build; Playwright is added when the first browser journey exists.

## Architecture decision follow-ups

- Confirm exact Azure region/model deployment and quotas before AI implementation.
- Select production tile provider before scale or offline-map capability; standard OSM tiles prohibit bulk/offline prefetch.
- Define a canonical Indian AQI calculation module from CPCB documentation and independently test breakpoint behavior.
- Establish cache TTLs per provider after observing response headers and update cadence.
