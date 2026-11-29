# Known limitations and future roadmap

## Current boundaries

- CPCB and OpenAQ coverage and credentials determine measured data availability. Current Open-Meteo fallback is a regional estimate. Indian AQI is indicative only when the sample coverage qualifies. Model forecasts have no neighbourhood accuracy or guaranteed performance.
- The planner handles fixed and flexible activity drafts and forecast exposure comparisons. Day-wide carbon optimization and a verified India-specific transport factor set remain open. Transit distances and durations can be entered manually.
- Indoor measurements require user-provided sensor data. Filter sizing is calculated. Exposure estimates are outdoor concentration–time proxies.
- Static recommendations and selected AI responses rely on source applicability and current data. Translation is complete for core navigation, the assistant, and alerts, with older English copy and browser-specific speech behavior remaining.
- The PWA supports previously retrieved city data. The separate demo uses fictional scenario inputs and deterministic calculations only. Notifications are evaluated while the app runs.
- The impact ledger is local and anonymous community aggregates are process-local. No durable cross-instance ledger or account synchronization is supplied.

## Before public release

1. Validate the Azure link, access controls, CORS and browser rollout on approved staging resources. Exercise all credentialed integrations and confirm permissions and quotas. Review source-specific redistribution rights.
2. Add shared limits for public APIs and model usage, approved telemetry and retention settings, an incident contact, and an operational budget. Run load and resilience tests.
3. Complete manual accessibility and locale review and review emergency-symptom escalation copy with qualified advisors.

## Later product work

Calibrate forecast comparisons by city against suitable observations. Extend the planner to compare day-level commute and scheduling trade-offs. Add Indian transport factors and locally verified transit feeds where available. If approved, move opt-in community aggregation to privacy-reviewed durable storage and evaluate scheduled notifications only with an actual push service.
