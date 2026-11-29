# Routine planning and indoor air

## Routine planner

Select a saved household member and a planning date in India Standard Time. The timeline shows recurring activities and overnight carryovers. Fixed activities are read-only. Flexible activities can have an editable in-session alternative. Drafts do not replace saved activities or persist after leaving the page.

Forecasts load when requested for the saved city. Automatic alternatives treat flexible exercise as an outdoor-activity scenario. The planner compares the original duration with morning, afternoon and evening alternatives. A choice must be in the future, have continuous compatible PM2.5 and dry-weather forecast coverage, avoid existing commitments, and have a PM2.5 concentration-time proxy more than 10% below the baseline. The comparison threshold is a product heuristic with no clinical meaning. The app integrates regional hourly concentrations over the fraction of each UTC hour occupied. Open-Meteo precipitation uses the preceding hour. Incompatible grids, missing hours or weather, and retrievals older than three hours cannot support a proposed time.

The proxy is in µg·h/m³. It is neither inhaled dose nor a numerical health benefit. Changing time does not itself show an emissions reduction. The draft recalculates after edits and flags schedule conflicts.

## Indoor air assistant

Start manually or copy saved home characteristics into an in-session draft. Specify cooking, exhaust, ventilation, purifier availability, smoke sources, room occupancy, and room dimensions. A city lookup provides separate outdoor context. Window opening remains conditional on official guidance and indoor safety. Optional PM2.5 is a time-stamped user-reported reading. The app calculates no indoor AQI.

The calculator estimates particle CADR as `floor area × ceiling height × target equivalent clean-air changes per hour`. Four is an editable sizing assumption, not an outdoor ventilation requirement or safety threshold. For example, 20 m² with a 2.5 m ceiling yields 200 m³/h at that target. This assumes well-mixed air and uses a rated device value at the selected fan speed. Field performance depends on room conditions, the device, and filter maintenance.

Guidance cites [EPA indoor air](https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality), [home filtration](https://www.epa.gov/indoor-air-quality-iaq/guide-air-cleaners-home), and [cleaner rooms](https://www.epa.gov/wildfires/how-create-cleaner-air-room-home). Heat and required ventilation remain important during smoke episodes.

Both tools expose the existing [grounded AI explanation](GROUNDED_AI.md) flow. The gateway and per-request opt-in remain required for cloud access. Draft timings, room dimensions, occupancy, and sensor readings are not sent to model providers.
