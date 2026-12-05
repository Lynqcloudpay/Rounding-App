# Encrypted iPad ↔ hospital-PC sync — design

## Intent
One rounding list on the iPad and the hospital computer. Edits made on either show up on the
other without any readable patient data leaving the devices. Private use for now; may later be
sold to students, residents and fellows, so nothing here should assume a single hard-coded user.

## Constraints
- Hospital PC: browser only, no camera, nothing persists after logout (Hospital PC Mode,
  sessionStorage). It must be re-linked at each login, quickly.
- iPad: home-screen web app (separate storage from Safari), has the camera, keeps data.
- Hosting: existing Vercel project. No new accounts or paid services. Storage is the Firebase
  project whose service-account credentials are already set in Vercel (`FIREBASE_*`, Production).
  Vercel Blob was rejected: its Hobby quota (2,000 writes, 10,000 reads a month) is far too small
  for a list that syncs after every edit.
- The server must never be able to read patient data.

## Approaches considered
1. **Encrypted relay + one-time pairing code (chosen).** Data is encrypted on the device with
   a 256-bit key that only linked devices hold; the server stores opaque blobs. A new device is
   linked by typing a 6-character code shown on it into an already-linked device.
2. Passphrase-derived key. No pairing step, but a weak passphrase can be brute-forced offline if
   the server data leaks, and it must be typed on shared hospital keyboards. Rejected.
3. No server (file/QR copies). Cannot reflect changes both ways live. Rejected.
4. QR scan instead of a typed code. iPad home-screen apps cannot receive QR scans from the Camera
   app, and in-app scanning needs a QR decoding library. Rejected in favor of the typed code
   (decided by the builder; same security).

## Design
- **Keys.** Vault key K = 32 random bytes (WebCrypto). Vault id = first 32 hex chars of
  SHA-256("rl-vault-v1|" + K). Access token = HMAC-SHA256(K, "rl-token-v1"). The server stores
  only SHA-256(token) and rejects pulls/pushes with a different token.
- **Payload.** An envelope `{v, records, stamps, tombs}` is serialized, encrypted with AES-GCM
  (random 96-bit IV) and pushed whole. Records cover `patients`, `team`, `archive` (by id) plus
  `settings` and `lastRollover`. Demo patients never sync. AI keys and the learned-vocabulary
  store do not sync (builder's call; can be added later as an opt-in).
- **Change detection without touching every edit site.** The sync layer keeps a per-device
  snapshot of each record's hash. Before each sync it re-hashes: a changed or new record gets a
  fresh timestamp; a record that disappeared gets a tombstone.
- **Merge.** Per record, newest timestamp wins (record or tombstone). When both devices changed
  the same record since they last agreed, it is merged three-way against that last agreed copy:
  fields changed on one side are kept, `todos`/`log` items merge by id, and a field changed
  differently on both sides takes the newer edit and is reported to the user as a conflict. A
  device that is joining a vault stamps what it already holds with 0, so its defaults never
  overwrite the vault. If most synced patients vanish at once (lost storage), the device asks
  before broadcasting deletions and restores from the vault by default. Pushes use the server's
  etag (Firestore update-time precondition); a stale push gets 409 and the client re-merges.
  Tombstones are kept 30 days. Payloads are gzip-compressed before encryption.
- **When it syncs.** On start, 2 s after each local save, every 45 s while visible, when the app
  returns to the foreground and when the network comes back. Remote changes are not applied while
  an inline edit, the patient form, the paste/batch windows or an AI call is in progress.
- **Pairing.** The new device creates a one-time ECDH P-256 key pair and a 6-character code,
  posts its public key under the code, and shows the code plus a 6-character fingerprint of its
  public key (48 bits, shown as three 4-character groups). On the linked device the user types the code; it fetches the public key, shows the
  fingerprint for comparison, then sends K encrypted with an ECDH+HKDF-derived AES-GCM key. The
  new device decrypts K and syncs. Offers expire after 10 minutes and are deleted when used. The
  fingerprint check stops a malicious server from swapping keys.
- **Hospital PC.** Linking from the PC turns on Hospital PC Mode, so K, sync metadata and patient
  data live in sessionStorage and are wiped on close or "Lock & Wipe PC" (which unlinks first so
  the empty list is never synced as deletions). Because browsers can restore a closed tab with its
  sessionStorage, a synced shared PC clears itself when the page loads as a restored tab, and
  after 30 minutes without activity.
- **Server.** `api/sync.js`, POST only, ops: `push`, `pull`, `forget`, `pair-offer`, `pair-get`,
  `pair-answer`, `pair-poll`. Storage: Firestore collection `rl_sync`, one document per path.
  Max payload 3 MB (Firestore documents cap at 1 MB, which compression keeps us well under). An
  in-memory store is used when no Firebase credentials exist (local tests).

## Non-goals / anti-goals
- No accounts, no email, no server-side search.
- Never send plaintext patient data to the server, even as a fallback.
- A sync failure must never delete local data.

## Left to the builder
UI placement and wording, polling intervals, blob cleanup details.
