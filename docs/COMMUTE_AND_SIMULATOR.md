# Commute planner and What-If Simulator

## Routing

Walking, regular cycling, and driving use the [current HeiGIT Directions API](https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/requests-and-return-types). The server posts two rounded longitude/latitude points to `https://api.heigit.org/openrouteservice/v2/directions/{profile}/geojson`, reads the distance and duration summary, and preserves per-mode availability. The [provider retired the previous hostname](https://ask.openrouteservice.org/t/url-api-openrouteservice-org-removed/8189).

The app accepts public landmarks only with a sharing confirmation. It does not store trip assumptions or submitted coordinates, and it rounds coordinates before sending them to HeiGIT. Base walking, cycling and driving durations are provider estimates. They do not include live conditions or establish route safety. The UI attributes openrouteservice, HeiGIT, and OpenStreetMap.

Routing is off by default. Activate the function-key-protected `POST /api/commute/routes` with `ORS_ROUTING_ENABLED=true` and server-side `OPENROUTESERVICE_API_KEY`. Enable `VITE_ORS_ROUTING_AVAILABLE=true` only behind an authenticated same-origin gateway that supplies the function key on the server. No keys belong in the browser. The handler caps itself at 24 provider calls per minute per process and honors provider cooldowns. Confirm the current plan, quota, and terms in the [HeiGIT account](https://account.heigit.org/) before enabling. No resources were provisioned. Manual comparison works independently. No local transit feed is configured.

## Emissions calculations

- Reference set is UK DESNZ 2026. Use it only as an opt-in illustrative proxy outside the UK. The average petrol car uses **0.16152 kg CO₂e/vehicle-km**, divided by the occupants including the driver. [Official factor example](https://www.gov.uk/government/publications/college-corporation-financial-management-good-practice-guides/streamlined-energy-and-carbon-reporting-for-college-corporations)
- The average local bus uses **0.10151 kg CO₂e/passenger-km**, based on UK reference occupancy **13.62**. It is not divided by user-entered occupancy again. That input describes the scenario. [Official methodology](https://assets.publishing.service.gov.uk/media/6a2940543b15d05a7ce3202e/2026-GHG-conversion-factors-methodology-report.pdf)
- Both factors cover operational exhaust. They exclude fuel supply, manufacture, and infrastructure. Human-powered walking and cycling have zero direct operational transport emissions within this boundary. Other transit factors are unavailable; the app does not substitute zero.
- Results compare absolute changes. Relative change is available only when the baseline is positive.

## Outdoor concentration-time proxy

The app integrates regional hourly PM2.5 × time (µg·h/m³) across explicitly entered outdoor minutes beginning at departure or activity start. It excludes cabin conditions, breathing rate, route gradients and roadside pollution. Forecast retrievals older than three hours, gaps, incompatible units and mixed grids cannot support a numerical comparison. A zero-minute assumption implies zero outdoor time in this calculation alone. It says nothing about total exposure.

Weekly comparisons sum only days for which both alternatives have valid forecast coverage. The app shows paired coverage and never projects unavailable days. The six presets are timing, duration, shared transportation, mode comparison, shifting a flexible activity, and paired weekly outdoor routines. Edits are hypothetical and do not update saved routines.

The optional existing GenAI path receives only validated directional categories and a coverage label, never coordinates, trip inputs, quantities or household details. Models select vetted explanation text and citations. No model calculates or replaces either metric.
