# Regional intelligence and impact tracking

## FIRMS and smog context

The [NASA FIRMS Area API](https://firms.modaps.eosdis.nasa.gov/api/area/) serves NOAA-20 VIIRS near-real-time detections as CSV. The configured server key stays in the backend. The app snaps a city centroid to a half-degree grid and requests a two-by-two degree box for three UTC calendar days. It discards detections outside the box or older than 48 hours and displays up to 100 recent unique rows with acquisition time and any reported VIIRS confidence class. Empty coverage is distinct from an invalid response or outage. Confidence describes the satellite detection. Clouds, satellite passes, and latency limit coverage. Zero detections cannot establish zero fires. [NASA VIIRS product guide](https://earthdata.nasa.gov/s3fs-public/2024-07/VIIRS_C2_AF-375m_User_Guide_1.0.pdf)

Set `FIRMS_ENABLED=true` with a free `NASA_FIRMS_MAP_KEY` server-side. The protected `GET /api/environment/fires?lat=…&lon=…` requires a function key. Use the existing authenticated same-origin gateway pattern to inject that key server-side. Set `VITE_FIRMS_AVAILABLE=true` after the gateway is configured. The endpoint caches each box for ten minutes, deduplicates concurrent reads, caps requests locally, and honors throttling. NASA documents a limit of 5,000 transactions per ten minutes and some requests can consume multiple transactions. Use provider quota monitoring across replicas. [NASA MAP_KEY](https://firms.modaps.eosdis.nasa.gov/api/map_key/)

Open-Meteo supplies wind, humidity, precipitation, visibility and boundary layer height when available. Weather conditions are regional model estimates and PM2.5 direction uses six contiguous usable forecast hours. Stale and gapped forecasts withhold the trend. The persistence indicator is a heuristic using weak wind, shallow mixing or low visibility alongside the pollution trend. Current precipitation is displayed separately because it is not necessarily a one-hour total. Nothing in the panel attributes pollution to an individual hotspot or other source. [Open-Meteo forecast schema](https://github.com/open-meteo/open-meteo/blob/main/openapi/forecast.yml)

Data Trust provides a representative reading's source, time and age, retrieval time, data classification, core pollutant completeness, and straight-line station distance when the reading is an observation with a known station. Completeness counts only a reported concentration with a unit.

## Personal impact

My Impact saves explicit completed actions in browser IndexedDB. The key is local date, minute, and activity type. An atomic insert prevents duplicate entries and retries from double-counting. Plans and simulator results never enter the log automatically. The log supports individual and complete local deletion.

Last-seven-day and calendar-month totals use IST and display the number of contributing estimates. Optional transport comparisons reuse the [versioned emissions boundary](COMMUTE_AND_SIMULATOR.md) against a user-entered usual-trip baseline. Outdoor comparison uses user-entered PM2.5 concentration estimates and duration. These inputs are unverified and are never treated as observed or personal dose. Missing estimates stay unavailable.

## Community totals

The community view is opt-in. A submission contains the count of confirmed actions over the last seven IST dates, capped at 30, plus a random daily retry token. It carries no coordinates, activity details, household attributes, or health preferences. The server keeps counts and hashes of random retry tokens for the current day. On closure it retains only a count and report total. It exposes the previous closed day when at least five accepted reports exist, rounded down to steps of five. No provisional, individual, or geographic breakdown is published.

This is an in-memory single-instance implementation. Restart or scale-out can lose or split reports. Retried reports are deduplicated per token and instance, and the dashboard does not estimate unique households or people. Public rollout requires durable shared aggregation, anti-abuse controls and appropriate access-log policy. Sending the aggregate contribution is irreversible because individual entries are not retained.
