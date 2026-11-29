# AeroSathi AI

AeroSathi helps urban households interpret air quality, plan around winter smog, improve indoor air, and compare trips. It labels observations, forecasts, and estimates by source and freshness. The connected assistant uses Azure OpenAI to answer questions from validated environmental evidence.

[Open AeroSathi AI](https://aerosathi-ai.vercel.app) or [try the interactive demo](https://aerosathi-ai.vercel.app/demo). On the live site, check [your city’s air quality](https://aerosathi-ai.vercel.app/dashboard), ask [Azure OpenAI](https://aerosathi-ai.vercel.app/assistant) what the evidence means, then turn that guidance into a [family routine](https://aerosathi-ai.vercel.app/routine-planner) or compare [commute options](https://aerosathi-ai.vercel.app/smart-commute).

## Run locally

Use Node.js 22 (CI pins 22.23.5), npm, Azure Functions Core Tools 4 and Azurite. Run commands from the repository root, except where noted.

```powershell
npm ci
Copy-Item apps/api/local.settings.example.json apps/api/local.settings.json
```

Start Azurite with default ports in a separate terminal. Set provider values in the ignored `apps/api/local.settings.json` as needed. Azure Functions reads this file. The browser build reads only public variables from `apps/web/.env.local` and `apps/web/.env.production`.

```powershell
# Terminal 1
npm run dev:api

# Terminal 2
npm run dev

# Confirm the API and open http://localhost:5173
Invoke-RestMethod http://127.0.0.1:7071/api/health
```

Vite forwards `/api` to port 7071. Use `npm run build` after changes to regenerate the compiled Functions files before restarting the API. For optional cloud AI, routing, and FIRMS locally, set both the server flag and matching public Vite flag. Use localhost and test profiles only. Core Tools normally bypasses Function authorization locally, so this mode cannot verify production authentication.

Without provider credentials, the dashboard can still use public Open-Meteo data when online. For a self-contained demonstration, open [the locally served demo](http://localhost:5173/demo). The demo labels fictional inputs, runs deterministic calculations, makes no environmental or AI requests, and can reload offline after the production shell is cached. It does not simulate provider responses in the live dashboard.

## Verify and package

```powershell
npm run validate
npm run package:functions
npm run verify:functions
npx --no-install playwright install chromium
$env:PLAYWRIGHT_PWA = 'true'
npm run test:e2e
npm audit --registry=https://registry.npmjs.org
```

The frontend output is `apps/web/dist`. The Functions output is `dist/functions` after packaging. For optional provider checks set `ENVIRONMENT_LIVE_SMOKE=1` before `npm test`. OpenAQ and CPCB tests also require the corresponding keys in the test process environment.

## Deploy to Vercel

Import the repository into Vercel with the repository root as the project root. Vercel serves `apps/web/dist` and the Node API under `/api`. Store provider keys as sensitive server-side Vercel environment variables. Keep local environment files private and ignored, and use `.env.example` for variable names. Enable public feature flags only for configured services. Visitors can use Azure OpenAI, routing, and satellite data without signing in. These routes apply visitor and instance limits. Configure provider-side spend controls for a deployment-wide ceiling. Open `/demo` for clearly labeled illustrative scenarios without provider calls.

## Deploy the connected app to Azure

Use Azure Static Web Apps Standard linked to an existing Azure Functions v4 app on Linux Flex Consumption with Node 22. CI runs without Azure access. After approval, the manual release workflow uploads both packages from a reviewed commit SHA and checks the linked health endpoint. A locally built package does not prove that service-side linking, auth, or publishing will succeed.

- [Deployment, authentication and rollback](docs/DEPLOYMENT.md)
- [Provider keys and configuration](docs/PROVIDER_SETUP.md)
- [Costs and limits](docs/COST_CONTROL.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Challenge traceability](docs/CHALLENGE_TRACEABILITY.md) and [Phase 11 verification](docs/TEST_REPORT.md)
- [Live and fallback demo script, including the two-minute pitch](docs/DEMO_SCRIPT.md)
- [Known limitations and roadmap](docs/ROADMAP.md)

## What is available

The app includes dashboard and station history, regional forecast/smog views, local household profiles, routine planning, indoor guidance and purifier sizing, commute comparisons, What-If scenarios, impact tracking, a multilingual grounded assistant, alerts while the app runs, and a PWA shell. Credentialed views degrade when their services are unavailable. Environmental estimates are informative and represent their stated resolution and assumptions.

The monorepo contains the React/Vite frontend in `apps/web`, the TypeScript Function app in `apps/api`, shared schemas and calculations in `packages/contracts`, and release procedures in `docs`.
