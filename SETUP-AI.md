# AI Dictation Setup Guide

The Rounding List app has built-in AI dictation. Tap the mic button, speak your chart review, and the AI parses your words into the right fields — story, consult reason, PMH, meds, labs, echo, cath, and log entries. You review what it heard before anything is written.

## How it works

The app uses your **browser's built-in speech recognition** (no server needed). Your speech is transcribed in real time by the browser, then the transcript text is sent to **Ollama Cloud** for parsing into structured fields. You see a preview — tap "Apply" or "Discard."

Because Ollama's API doesn't support CORS (browser security), the request goes through a small proxy (`proxy.cors.sh`) that adds the necessary CORS headers. The proxy just forwards the request — it doesn't store your data.

```
Your browser  ──speech──▶  Browser SpeechRecognition  ──▶  transcript  ──▶  proxy.cors.sh  ──▶  Ollama Cloud  ──▶  JSON fields
     ▲                                                                                                              │
     └────────────────────────────────  preview / accept  ◀─────────────────────────────────────────────────────────┘
```

Nothing is written to the patient's card until you tap "Apply."

## Your app URL

**https://rounding-list-app.surge.sh**

Bookmark this on every device you use. To update the app after editing `rounding-list.html`, double-click `deploy.command`.

## Setup (2 minutes)

### 1. Get an Ollama Cloud API key

1. Go to https://ollama.com → Settings → API Keys → New API key
2. Copy the key

### 2. Enter your API key in the app

1. Open **https://rounding-list-app.surge.sh** in your browser
2. Tap the **AI Key** button in the toolbar
3. Paste your Ollama key and click OK

The key is stored only in that browser's localStorage — it's never in the page source or sent anywhere except Ollama (via the proxy). You enter it once per device.

### 3. Start dictating

- **Adding a new patient:** Tap **+ Patient**, then tap **Dictate to AI**, speak your chart review, tap "tap to stop." Fields fill in — review and save.
- **Updating a patient:** Tap the mic button on any patient's row, speak the update, tap stop. Review the preview (old → new for changed values), then tap **Apply**.

### 4. Add to Home Screen on iPad (optional)

In Safari, tap Share → "Add to Home Screen." The app opens full-screen and is cached for offline viewing (dictation still needs internet).

## Using dictation

### Adding a new patient (primary use case)

1. Tap **+ Patient** to open the Add Patient modal.
2. Tap the **Dictate to AI** button at the top of the modal.
3. Speak your chart review naturally, like you're talking to a colleague:
   > "History of AFib and heart failure. Currently on Entresto, metoprolol, and Lasix 40 BID. Last echo April 1st EF 55 percent. Last cath last year, NLD. Consulted for chest pain. Initial troponins 0.02. EKG no ischemia. BNP 400."
4. Tap "tap to stop" to stop recording.
5. Wait a few seconds — the browser transcribes and Ollama parses.
6. The fields fill in automatically. Review them, add a room label, and tap **Save patient**.

### Updating an existing patient

1. Tap the mic button on any patient's row. The recording bar appears and the card gets a red pulse.
2. Speak the new information (e.g., "Echo is now 45%, BNP is 400").
3. Tap "tap to stop" to stop recording.
4. Review the preview. Each field shows what changed:
   - **old → new** for replaced values (e.g., "EF 30% → EF 45%")
   - **+ new** for appended items (PMH, meds, log entries)
   - **new value** for fields that were previously empty
5. Tap "Apply to patient" to write the changes, or "Discard" to cancel.
6. After applying, the card shows small **←old** annotations next to changed values, so you can see what the AI updated at a glance. These clear when you edit that field or save through the modal.

### What the AI fills in

| Field | How it's applied |
|-------|-----------------|
| Story (one-liner) | Replaces the existing one-liner |
| Consult reason | Replaces the existing consult reason |
| PMH | Appends to existing PMH (deduplicates) |
| Meds | Appends to existing meds (deduplicates) |
| Drips | Replaces the existing drips |
| Echo | Merges provided fields (date, EF, note) |
| Cath | Merges provided fields (date, note) |
| Labs (Cr/Tn/BNP/EKG) | Merges provided values; unmentioned labs are preserved |
| Log | Appends events to today's log |

### Tips for best results

- Speak naturally — no need for special syntax or commands.
- Pause briefly between sections if the AI misses something.
- The model is `glm-5.3-flash:cloud` (fast and accurate for medical parsing). To switch models, edit the `AI_MODEL` constant near the top of the script in `rounding-list.html`.
- If speech recognition stops on its own (some browsers cap at ~60 seconds), just tap the mic again and continue.

## Troubleshooting

**"Speech recognition not available in this browser"** — Use Safari (iPad/Mac) or Chrome. Firefox doesn't support the Web Speech API. On iPad, make sure Safari has microphone access: Settings → Safari → Microphone.

**"No speech detected"** — The browser didn't hear you. Check that your microphone is working and that the browser has microphone permission (Safari: Settings → Safari → Microphone; Chrome: click the camera icon in the address bar).

**"Ollama API key invalid or expired"** — Tap the **AI Key** button and re-enter your key. Get a new one at https://ollama.com → Settings → API Keys if needed.

**"Ollama HTTP 5xx" or parsing fails** — The CORS proxy may be temporarily down. Wait a minute and try again. If it persists, the proxy service (proxy.cors.sh) might be unavailable.

**"Dictation unavailable from a file:// page"** — You opened the HTML file by double-clicking it. Speech recognition requires HTTPS. Use https://rounding-list-app.surge.sh or run `start-ai.command` to open it from http://127.0.0.1:8808.

**Data is different on different devices** — Each device/browser has its own localStorage. Use the **Backup** button to export a JSON file, then **Restore** on the other device to transfer patient data.

## Privacy

- Speech recognition is done by your browser (Chrome uses Google's recognizer; Safari uses Apple's). Audio is processed by the browser's speech service, not stored.
- Only the transcript text is sent to Ollama Cloud (via proxy.cors.sh for CORS) for parsing into fields. The proxy forwards the request and does not store data.
- The Ollama API key is stored in your browser's localStorage — never in the page source or sent anywhere except Ollama.
- Patient data lives in the browser's localStorage (unencrypted). Protection is via your device's passcode/Touch ID/Face ID.
- No data is synced to iCloud, Dropbox, or any other cloud service. Use Backup/Restore to move data between devices.

## Files

| File | Purpose |
|------|---------|
| `rounding-list.html` | The entire app — hosted at rounding-list-app.surge.sh |
| `sw.js` | Service worker for offline caching |
| `manifest.json` | PWA manifest for Add to Home Screen |
| `deploy.command` | Deploys the app to surge.sh (double-click to update) |
| `start-ai.command` | Optional: starts a local server on your Mac (for testing) |
| `serve-ai.py` | Optional: local HTTPS/HTTP server (called by start-ai.command) |