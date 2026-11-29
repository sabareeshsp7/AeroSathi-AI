# Data Sources and Semantics

## Required state taxonomy

| State         | Meaning                                                                                            | UI requirement                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `observed`    | Instrument measurement reported by a named monitoring source                                       | Show station/source, measurement time, retrieval time, pollutant, unit, QA caveat, and AQI standard if present.     |
| `forecast`    | Model output for a future or current period                                                        | Show model/provider, issue/retrieval time, valid time, spatial resolution where known, and uncertainty/limitations. |
| `estimated`   | AeroSathi calculation from stated inputs and method                                                | Show method, assumptions, input provenance, range/uncertainty, and never imply direct measurement.                  |
| `cached`      | Previously retrieved valid datum used because fresh retrieval is unavailable or for offline access | Show original state/source/time plus cache age and a stale/degraded banner.                                         |
| `unavailable` | No valid datum can be supplied                                                                     | Show cause category and recovery action; do not substitute a plausible number.                                      |

“Live” is marketing shorthand and must not appear without the precise state and timestamp.

## Source roles

- **CPCB/Data.gov.in:** primary Indian measured station/AQI source. Treat abnormal values and missing fields as possible instrument/data-quality issues, not facts to smooth away silently.
- **OpenAQ v3:** measured observations and station metadata aggregated from underlying sources. Preserve original attribution and license; use as complementary/fallback coverage, not automatic truth arbitration.
- **Open-Meteo Air Quality:** modeled air-quality forecast. Never call it a monitor reading. Its US and European AQI variables retain those names and are never presented as Indian AQI.
- **Open-Meteo Weather/Historical:** weather forecast and reanalysis context. Historical reanalysis is modeled, not a local station observation.
- **OpenStreetMap:** interactive base map only under standard tile-service policy. Offline application data does not include offline OSM tile packs.
- **openrouteservice:** route geometry/duration/distance for alternative comparison. Exposure and emissions values are separate AeroSathi estimates with their own method.
- **NASA FIRMS:** satellite thermal anomaly/fire hotspot intelligence. Proximity or wind alignment may support an explanatory indicator but cannot establish direct local causation.
- **User/sensor input:** user reports are self-reported; connected indoor sensor readings are observed only when device, timestamp, unit, and status are available.

## Canonical metadata minimum

Every environmental response should eventually include: state, source name and URL, provider record/station ID when available, retrieved time, effective/observed/forecast time, timezone, coordinates or area, parameter, numeric value, unit, AQI standard/method if applicable, validation/quality flags, attribution, license link, cache status, and limitations.

## Reconciliation rules

- Do not average stations, pollutants, time windows, units, or AQI standards without an explicit documented method.
- Prefer nearest appropriate recent measured station only after exposing distance and timestamp; “nearest” does not mean representative of personal exposure.
- Deduplicate by provider/source identifiers and timestamps, not display names alone.
- Store raw response hashes/metadata where lawful for audit, while minimizing retained personal query data.
- Reject impossible/non-finite values and contract drift; quarantine suspicious-but-possible values with quality flags rather than silently correcting them.
- Normalize units only with tested conversions and retain original value/unit metadata.

## Freshness and uncertainty

Phase 02 must set source-specific freshness thresholds based on documented cadence and observed response behavior. Until then, no universal “fresh” threshold is claimed. Forecast uncertainty should use provider-supplied information when available; AeroSathi estimates use ranges and sensitivity analysis rather than false precision.
