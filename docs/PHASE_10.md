# Alerts, language, and offline use

Choose English, Hindi, Kannada, or Tamil from the workspace header. The choice stays in this browser and sets the HTML language for assistive technology. Core navigation, alert settings, data statuses, and assistant output follow the selection. Provider names, source titles, technical units, and some detailed copy in earlier screens retain their original language.

The assistant sends the selected locale along with the existing minimal request. Azure OpenAI or Gemini selects approved action, evidence, citation, and time references. The server renders these selections with curated guidance in the requested language. The rule-based response uses the same translations. Speech buttons use the browser's own recognition and synthesis where available. Recognition only fills the editable input. The browser may send audio to its own speech service. Azure Speech and Translator remain disabled and require separate configuration and free-tier verification before enablement. [Browser speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)

## Alerts

- Choose Delhi, Mumbai, Bengaluru, or Kolkata and a US or Indian AQI standard. A threshold or severe warning requires a fresh value in that standard. A US model estimate is labelled as estimated. An Indian alert needs a matching Indian AQI field from the feed.
- Forecast-change alerts compare PM2.5 across at least three matching future forecast timestamps. A change can be an increase or decrease. The first valid response is the comparison baseline.
- Routine reminders and quiet hours use IST. Quiet hours silence browser notifications while new entries remain in the in-app center. An equal start and end disables quiet hours.
- The app evaluates environmental alerts every five minutes while running and online. Routine reminders can appear while the app is open offline. Browser notifications require an explicit user action and the browser's permission. Clearing visible history retains recent deduplication keys.
- The MVP has no push subscription or scheduled backend. Browser throttling or a closed app can cause an alert or reminder to be missed. [Notification permission](https://developer.mozilla.org/en-US/docs/Web/API/Notification/requestPermission_static)

## Installation and offline storage

The production build includes a versioned app-shell service worker, a manifest, and 192- and 512-pixel icons. Settings offers installation when the browser exposes a prompt. Some browsers use an install option in their menu. Use HTTPS or localhost. The first successful online visit primes the shell. [Service workers](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers) · [Install prompt](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeinstallprompt_event)

The browser stores up to 16 validated city-level current and forecast responses for air quality and weather. The dashboard restores the last selected Indian city. A saved response expires after 24 hours. Offline and degraded reads preserve original source and timestamps, with explicit cached and stale labels. Cached forecasts are unavailable to alert evaluation and scheduling calculations. The app shell and snapshot cache exclude public OpenStreetMap tiles, device-location queries, household profiles, and AI exchanges. Clear site data to remove these preferences and cached responses.

Keyboard focus remains visible, language changes set the document language, and reduced-motion settings suppress transitions and animations.
