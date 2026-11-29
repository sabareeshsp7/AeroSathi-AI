# AeroSathi AI Development Rules

These rules apply to the entire repository. More specific `AGENTS.md` files may add constraints but must not weaken these rules.

## Scope and delivery

- Read existing repository files before changing them and preserve working behavior.
- Work phase-by-phase according to `docs/PROJECT_PLAN.md`; do not begin a later phase without authorization.
- Prefer small, typed, testable modules over monoliths and avoid unnecessary dependencies.
- Every user-facing feature must define loading, success, empty, error, and degraded states.
- Every new module requires proportionate automated tests.
- Run formatting checks, lint, type-check, tests, and builds before handoff.

## Data integrity and safety

- Never invent live AQI, forecasts, measurements, provider responses, or AI outputs.
- Label every environmental value as `observed`, `forecast`, `estimated`, `cached`, or `unavailable`, including source, retrieval time, observation/forecast time, units, and uncertainty/limitations where available.
- Never label US AQI or European AQI as Indian AQI. Preserve the provider's index standard and calculation method.
- Do not claim exact personal exposure, medical diagnosis, guaranteed protection, or indoor measurements without a real sensor or explicit user input.
- Treat AI recommendations as guidance. Explain assumptions, evidence basis, expected direction and estimated impact range; never fabricate precision.
- Validate external data at ingress with Zod and fail safely when contracts drift.
- Confirm provider endpoints, schemas, licenses, limits, and attribution against official documentation before integration.

## Security and privacy

- Provider and AI credentials are server-only. Never expose secrets through `VITE_*`, browser bundles, logs, errors, source control, or telemetry.
- Never commit `.env`, `local.settings.json`, credentials, tokens, personal addresses, raw schedules, or sensitive household profiles.
- Use least privilege, managed identity where supported, Key Vault in production, HTTPS, bounded timeouts, allowlisted upstream hosts, input validation, output encoding, and rate limiting.
- Minimize personal data, request consent for location/profile use, define retention, support deletion, and redact telemetry.
- Do not create paid Azure resources automatically. Provide plans and obtain explicit approval before deployment or billable provisioning.

## Product and UX

- Use a premium light theme throughout, with accessible contrast, keyboard navigation, visible focus, responsive layouts, reduced-motion support, and clear plain-language uncertainty.
- Do not add decorative or nonfunctional controls. Disabled or unavailable actions must explain why.
- Offline mode may show only previously retrieved, timestamped data and must label it `cached`; never imply it is current.
- Keep Azure OpenAI as the primary recommendation engine and Gemini only as a configurable server-side fallback.
- Favor free data APIs and caching; minimize cloud use and provider calls.

## Git and operations

- Keep commits free of generated output and secrets. Do not rewrite user history or discard unrelated work.
- Pin CI runtime versions, use lockfiles, audit dependencies, and document security-relevant exceptions.
- Maintain `docs/API_REGISTRY.md`, `docs/DATA_SOURCES.md`, and `docs/PROGRESS.md` as integrations and phases evolve.
