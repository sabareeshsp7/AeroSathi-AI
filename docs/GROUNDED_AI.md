# Grounded environmental assistant

## Request and response

The AI Assistant, AI Routine Planner, and Indoor Air screens request an Azure OpenAI answer automatically. Chat sends the question, optional Indian city, and recognized topic and focus. The browser retains up to eight replies for the page session. Each turn is evaluated independently.

The authenticated JSON POST routes are `/api/ai/recommendations`, `/api/ai/chat`, `/api/ai/daily-plan`, and `/api/ai/indoor-guidance`. Send `cloud:true` with an optional short `question` and separately consented minimized household profile. Public `/api/ai/local/{mode}` routes remain available for existing rule-based API consumers.

A result includes origin, degraded reason, city, current environmental status, recommendations and a citation catalog. The server fetches the same Phase 02 environmental feeds, validates data, and runs Phase 03 timing and trend logic. Missing and stale data remain explicit. Forecast timing is relative and uses Asia/Kolkata for display. Indoor estimates, personal dose and numerical health benefits are unavailable.

## Grounding

On the protected path, Azure OpenAI receives the question, normalized intent, approved action IDs, citation excerpts and available validated environmental evidence. Keep personal details out of questions. Household context continues to require separate consent.

The local knowledge catalog contains curated summaries from [CPCB](https://www.airquality.cpcb.gov.in/ccr_docs/About_AQI.pdf), [WHO](https://www.who.int/news-room/questions-and-answers/item/air-pollution-personal-interventions-and-risk-communication), [India NCDC](https://ncdc.mohfw.gov.in/wp-content/uploads/2025/11/Ministrys-DO-dated-01.11.2025.pdf), and [US EPA](https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality). Documents include topic tags, review date, stable citation ID, URL, and geographic scope. US guidance is labeled as such and used for general indoor source control and filtration. Review catalog entries when the source changes.

The protected API requires a model-written answer alongside structured action, evidence, window and citation IDs. The server validates the shape and references. Displayed evidence values and forecast windows come from the server. The model is instructed to acknowledge gaps and keep numerical readings in the evidence cards. The prose itself is not independently fact-checked. The app shows an availability error when Azure fails or returns an invalid response.

## Provider configuration

For a GPT-5 mini deployment using the Responses API, set `AZURE_OPENAI_ENDPOINT` to the deployment resource's full `https://<resource>.services.ai.azure.com/openai/v1/responses` URL and set `AZURE_OPENAI_DEPLOYMENT=gpt-5-mini` when that is the deployment name. Store the key in a server-side secret setting.

The protected routes require Azure OpenAI. Gemini configuration does not enable fallback for these routes.

- Azure is primary. Use the official `openai` SDK against the [Azure OpenAI v1 endpoint](https://learn.microsoft.com/en-us/azure/developer/ai/how-to/switching-endpoints) with a [deployment supporting structured outputs](https://learn.microsoft.com/en-us/azure/ai-services/openai/how-to/structured-outputs). Set `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT`, and `AZURE_OPENAI_API_KEY` in server app settings. No dated API version or model name is pinned in code.
- Both providers are off by default. Set `AI_CLOUD_ENABLED=true` only after securing the deployment. The cloud routes use Azure Functions key authorization. For browser use, an authenticated same-origin gateway must authorize each caller and inject the function key server-side. Set the public feature flag `VITE_AI_CLOUD_AVAILABLE=true` only after the gateway is in place. Never give a function or provider key to the browser. When running Core Tools for trusted local cloud tests, use `func start --enableAuth`. No gateway or resources are provisioned here.
- Defaults are 9 seconds per provider, 768 output tokens, a 48 KB request and model prompt ceiling, eight concurrent generations per process, and 60 provider attempts per UTC hour per process. Set `AI_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`, and `AI_HOURLY_PROVIDER_LIMIT` to override. A limit of zero disables the hourly cap. The application tracks aggregate attempts, rejected outputs and reported token counts in memory. Protected answers bypass the response cache. Application logs omit request bodies. Configure gateway quotas and provider spend limits for cross-instance enforcement.

The browser re-reads local consent before preparing a personalized request and requires explicit confirmation for each one. Raw schedules, exact distances, profile IDs and consent timestamps stay in the browser. Personalization reaches Azure only. An unavailable, unauthorized or exhausted cloud path falls back to clearly labeled rules.
