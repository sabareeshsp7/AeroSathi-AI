# Main Challenge 06 traceability

See [Phase 11 tests and extended feature matrix](TEST_REPORT.md) for detailed evidence and limitations. Phase 12 adds release packaging and a disconnected demo. It does not replace credentialed checks.

| Requirement                                      | Implementation and demo evidence                                                                                                                                         |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Help households navigate winter smog             | Dashboard, station map, Smog Intelligence, family advisory workflows, alerts and indoor actions. Demonstrate real provenance and a local planning choice.                |
| Use real-time measured air quality               | CPCB and OpenAQ measurements are preferred; Open-Meteo regional estimates have a separate label. A connected demo needs successful measured-provider access.             |
| Generate personalized low-emission routines      | Household timeline and forecast-qualified flexible activity drafts, AI daily-plan guidance, and separate mode comparison. Full day-level carbon optimization is pending. |
| Evidence-based indoor improvements               | Source control, exhaust, filtration, cleaner room, sizing, and cited public guidance. Sensor readings are explicit user inputs.                                          |
| Sustainable lifestyle and transport alternatives | Walk, cycle, solo/shared car and manual public transport. Optional HeiGIT routing behind reviewer access.                                                                |
| Direct estimated impact                          | Mode-specific emissions and outdoor PM2.5 proxy use separate charts. Guidance with insufficient data stays qualitative.                                                  |
| Household and lifestyle personalization          | City, age bands, sensitivity, mode/distance, home, schedules and language in local profiles. Work or school activity represents occupation context.                      |
| Azure OpenAI primary with Gemini fallback        | Server-only conditional SDKs, citations and consent, rule-based fallback. Live keys and approval required. No model request occurs in the illustrative demo.             |

Additional features are tracked individually in [the full verification matrix](TEST_REPORT.md#requirements-traceability-matrix), including hourly and multi-day forecasts, historical pollution, mapping, profile protection, AI planning, indoor guidance, commute, simulation, FIRMS, dispersion, impact, community, localization, alerts, offline access, and data trust.
