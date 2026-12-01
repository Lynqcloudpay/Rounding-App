# Rounding List

A private, fast, single-file rounding list for cardiology with AI dictation and offline support. Accessible anywhere on any device (iPad, iPhone, Mac, Windows, Android) across any network.

## 🌐 Access Anywhere (Any Network)

**Live App URL:**
### 👉 **[https://rounding-list-app.surge.sh](https://rounding-list-app.surge.sh)**

Bookmark this link on your iPad, iPhone, laptop, or work computer. It works on:
- 🏥 Hospital Wi-Fi & Clinical Networks
- 📱 Cellular Data (5G/LTE)
- 🏠 Home Wi-Fi & Hotspots
- ✈️ **100% Offline** (once installed to your Home Screen or cached)

---

## 📱 How to Install on iPad / iPhone (Works Offline)

1. Open **[https://rounding-list-app.surge.sh](https://rounding-list-app.surge.sh)** in **Safari**.
2. Tap the **Share** button (box with upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add** in the top-right corner.
5. You'll see the **Rounding** app icon on your home screen.

> **Offline Mode:** The app uses an advanced Service Worker cache. Once installed, you can open the app and edit your rounding list anywhere—even in hospital basements or elevators with zero reception.

---

## ✨ Features

- **One horizontal row per patient, sorted by room — nothing to expand.** Left to right: room (black) · name (teal) · age/sex · code status (DNR red) · telemetry badge · consult reason in green · **PMH tags** (AFib, heart failure, HTN…) with a **+** to add one in place | story one-liner (why they came in) · cath · echo (EF) · **labs line — Cr, troponin, BNP, EKG** · meds with **anticoagulants/antiplatelets highlighted purple** | **the LOG** — one chronological feed of everything done, today first | **PLAN checklist** (red while open, struck when done).
- **Click any line to edit it in place.** Labs open dedicated boxes (Cr / Tn / BNP / EKG), echo opens EF + finding boxes, and the one-liner, cath, meds, and each log day open a one-line box. Enter saves, Esc cancels, clicking elsewhere saves.
- **Plan = to-do, one list.** Check items off as they're done — each check-off is **auto-logged to the patient's log** and offers an optional **result** (e.g. "LDL 61 on atorva 80", "EF 32%") that gets attached to that log entry.
- **AI dictation.** Tap the mic button on any patient row (or in the Add Patient modal) and speak your chart review out loud — the AI parses it into structured fields.
- **Freshness badges** turn green → amber → red as a study ages, so stale caths and echos jump out.
- **Print** produces a condensed paper sheet for rounding away from a screen.
- **Filter & Search** (matches PMH, names, rooms) and flexible sorting.
- **Backup & Restore** (JSON file export/import) to easily transfer your list between devices.

---

## 🎙️ AI Dictation Setup (One-Time)

The app transcribes speech directly in your browser and supports **Anthropic (Claude)**, **OpenRouter**, and **Ollama Cloud** (you can provide any single key, or multiple keys for automatic fallback) to parse clinical text into structured fields.

1. Open **[https://rounding-list-app.surge.sh](https://rounding-list-app.surge.sh)** on your device.
2. Tap the **AI Key** button in the top toolbar.
3. Paste an **Anthropic** key ([console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys), uses the official Anthropic SDK & Messages API with optional **Base URL**, **Custom Headers / Proxy Key** such as `x-charterward-key: <your gateway key>`, and a **Direct only** toggle for zero-Vercel routing), an **OpenRouter / OpenAI-compatible** key or gateway ([openrouter.ai/keys](https://openrouter.ai/keys)), or an **Ollama Cloud** key ([ollama.com](https://ollama.com) → Settings → API Keys) — or any combination — and tap **Save Settings**.
4. Tap the **🎤** button on any patient row or in the **+ Patient** modal to dictate!

---

## 🚀 Deploying Updates from your Mac

If you make edits to `rounding-list.html` on your Mac:
1. Double-click **`deploy.command`** in this folder.
2. It automatically bundles and uploads the new version to **https://rounding-list-app.surge.sh**.
3. All your devices will receive the update automatically when connected.

---

## 🔒 Privacy & HIPAA Model

- **Local Storage:** All patient data is stored strictly in your device's browser `localStorage`. No patient data is sent to or stored on any server.
- **Device Security:** Ensure your iPad/Mac has a strong passcode, Face ID/Touch ID enabled, and auto-lock configured.
- **Identifiers:** Use room numbers and initials rather than full identifiers for rounding lists.
- **Discharge:** Remove patients on discharge and keep regular JSON backups in secure storage.
