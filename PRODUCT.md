# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
A cardiology fellow (primary user today) carrying roughly 5–20 consult patients. Later audience: medical students, residents and fellows (possible commercial product). The list is used across the whole day equally: pre-rounding at a hospital PC, walking rounds with an iPad, afternoon follow-up, and evening sign-out.

## Product Purpose
A private rounding list: one place that holds each patient's story, data, today's events and open plan, fed by pasted EMR notes (Meditech Expanse) organized by AI, so the clinician spends less time typing and never loses track of what is done and what is missing. Success: the list is trusted enough to replace paper and is opened every day without friction.

## Positioning
Privacy-first by mechanism, not policy: patient text is scrubbed on the device by a deterministic engine before any AI sees it, dates go out only as ordered tokens, saved cards hold initials not names, and iPad/PC sync is end-to-end encrypted.

## Operating Context
- Sources: copy-paste of H&P, progress, cardiology consult notes, echo, cath and EKG reports from Meditech Expanse.
- Devices: iPad (home-screen web app, touch) and shared hospital PC (browser only, no camera, data wiped at logout).
- Rituals: daily new-day rollover, "seen" marking, presenting to the attending, I-PASS sign-out, printing a sheet.

## Capabilities and Constraints
- Single-file web app (rounding-list.html) with phi-engine.js, phi-lexicon.js, sync-core.js; hosted on Vercel; offline via service worker.
- Per patient: room, initials, age/sex, code status, telemetry, consult reason, PMH tags, one-liner, cath, echo, labs (Cr/Tn/BNP/EKG), meds (anticoagulants/antiplatelets flagged), daily log, plan checklist with pending flags, history.
- AI: paste-to-parse, batch morning update, spoken presentation / progress note / I-PASS, Privacy Audit with AI review.
- Constraints: no PHI to the AI unscrubbed; no exact dates to the AI; names stored as initials; must work on iPad touch and a desktop browser.

## Product Principles
1. The patient's state must be readable at a glance; detail on demand.
2. Every daily action (see, check off, add, update) is one tap or one line of typing.
3. Privacy is never traded for convenience.
4. The same list must feel native on iPad and on a hospital PC.

## Accessibility & Inclusion
Touch targets sized for iPad use while walking; readable in bright hospital lighting.
