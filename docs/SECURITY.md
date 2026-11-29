# Security and Privacy Baseline

## Trust boundaries

The browser is untrusted. It may hold public configuration and validated cached responses. Azure Functions and the Vercel Node API call credentialed data and AI providers from the server. Every external response is untrusted until schema-validated.

Public Vercel AI, route lookup, and satellite requests use ten-minute visitor and instance budgets and return HTTP 429 with a retry hint. Client addresses are hashed in process memory and never persisted by the application. These limits reset on cold starts and apply per server instance. Use upstream quotas or a shared rate limiter for a deployment-wide cap. Local secret files are ignored by Git and omitted from deployment archives.

## Controls

- Keep secrets in local uncommitted settings and approved Azure application settings/Key Vault; prefer managed identity for Azure services.
- Never use secret values in `VITE_*`, URLs where avoidable, client logs, analytics, exception bodies, screenshots, fixtures, or Git history.
- Validate request bodies, query bounds, coordinates, enums, locale, and schedules with Zod; cap payload sizes and reject unknown fields where appropriate.
- Allowlist upstream HTTPS hosts, block redirects to untrusted hosts, set connection/read deadlines, limit response size, and encode rendered content.
- Add per-user/IP privacy-aware rate limits and provider budgets before public release. Return safe error codes with correlation IDs, not stack traces.
- Treat provider text and retrieved content as untrusted input to models. Separate system policy from data, constrain tools, require structured output validation, and apply deterministic safety rules after generation.
- Minimize household data. Prefer coarse location and local-only profile storage; request explicit consent before precise location, notifications, speech, or server-side profile processing.
- Define retention and deletion before persistence. Redact coordinates, addresses, schedules, health sensitivities, prompts, and model responses from telemetry by default.
- Use CSP, secure headers, dependency review, lockfile integrity, secret scanning, code review, and environment protection for deployment workflows.

## Threats to address by implementation phase

| Threat                                   | Required mitigation                                                                                                                      |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Secret leakage                           | BFF-only keys, managed identity, Key Vault, `.gitignore`, secret scanning, rotation runbook.                                             |
| Prompt injection / unsafe recommendation | Trusted prompt boundary, structured schema, content filtering, evidence metadata, deterministic policy checks, user-visible limitations. |
| Provider poisoning or schema drift       | Zod validation, range/quality flags, source isolation, circuit breaker, provenance.                                                      |
| SSRF / abusive proxy                     | Fixed upstream allowlist, no user-controlled URLs, request bounds and quotas.                                                            |
| Location/profile privacy                 | Data minimization, consent, local-first state, retention/deletion, telemetry redaction.                                                  |
| Cache confusion                          | Cache key includes provider/query/version; original timestamps retained; stale data labeled `cached`.                                    |
| XSS / map injection                      | React escaping, sanitized rich content, strict CSP, validated GeoJSON and labels.                                                        |
| Alert spam or harm                       | Explicit opt-in, threshold transparency, quiet hours, deduplication, delivery audit, easy opt-out.                                       |
| Supply-chain compromise                  | Lockfile, minimal dependencies, Dependabot/code scanning plan, pinned Actions, audits.                                                   |

## AI safety boundaries

AeroSathi provides informational environmental guidance, not diagnosis or guaranteed protection. Recommendations must identify evidence basis, assumptions, direct estimated impact (prefer ranges), and limitations. The system must not infer indoor readings, exact personal dose, or clinical status. High-risk symptoms should be handled through carefully reviewed, locale-appropriate escalation copy in a later phase—not improvised by the model.

## Household profile privacy

Phase 05 stores household records and versioned consent in the browser's origin-scoped IndexedDB. The app has no profile server endpoint, telemetry, account sync, or cloud AI transmission. City is a user-entered label. The form uses age groups and structured fields without names, dates of birth, addresses, or medical records. Browser storage is accessible to scripts on the same origin and people using the same browser profile. Clearing browser site data can remove saved profiles.

Profiles persist until removed by the user or the browser. Individual deletion removes one profile. **Delete all household data**, available from My Family and Settings, clears every profile and the consent record. Only a new random revision token and empty state remain to prevent a stale tab from restoring deleted records. Writes use a transactional revision check. An older tab must reload before writing again. Browser deletion does not clear other devices or copies outside this origin.

Cloud AI preference defaults to off. A versioned opt-in is separate from confirming an individual request. If cloud AI is built later, the caller must re-read current consent immediately before preparing each request, show the minimized scope, and obtain separate affirmative confirmation. Revocation prevents future sends. The consent gate excludes the profile identifier, city, consent timestamp, exact distances and schedule times. Activity timing, duration, and distance use broad bands. The local preview is informational. No profile is sent in this phase.

## Incident basics

Phase 06 exposes cloud generation only through function-key-authorized routes. A production browser gateway must authenticate and authorize its callers before adding the key server-side. Public rule endpoints reject cloud and personalization payloads. See [grounded AI](GROUNDED_AI.md) for limits and the per-request consent protocol.

On suspected credential exposure: disable/rotate the credential, inspect provider and Azure audit logs, invalidate affected caches, remove the secret from active branches and artifacts, assess user/data impact, and document remediation. Never merely delete the latest file while leaving the secret in Git history.

Security contact and production data-retention periods remain deployment blockers.
