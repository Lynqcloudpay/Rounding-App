# PHI engine regression tests

All patient data in this folder is synthetic (invented names, numbers and places).

Run from the `Rounding-App` folder:

```bash
node tests/phi/score.cjs tests/phi/corpus/heldout-2.json --verbose
```

Each case lists `phi` strings that must NOT survive scrubbing and `keep` strings (vitals, drugs,
eponyms, room numbers) that must survive unchanged. The scorer also checks pseudonymize-mode
round-trip restoration.

| Corpus | Purpose | Note |
|---|---|---|
| `dev.json` | tuning set | engine rules were tuned against it |
| `heldout-1.json` | first held-out set | scored blind once (95.0%), then used for tuning |
| `heldout-2.json` | second held-out set | scored blind once (93.9%), then used for tuning |
| `heldout-3.json` | third held-out set | scored blind once against the frozen build (92.3%; original engine 61.5%), then small fixes |
| `user-note-fake-718.txt` | realistic fake Meditech note | `node tests/phi/usernote.cjs`: ~70 planted identifiers must all be removed, in both modes |
| `user-note-fake-822.txt` | second fake Meditech note (room 822) | `node tests/phi/usernote2.cjs`: identifiers removed and listed clinical phrases kept |
| `long-cardiology-note.txt` | over-redaction check | a full progress note with no PHI |

Known corpus labeling errors (reported as "leaks" but not PHI): ages under 90 (`79 M`, `84F`, `87M`,
`87`), the year `2019`, `Will` used as "I will", and `93F` listed as keep in heldout-3.

Before trusting a change, write a NEW held-out set the rules have never seen, and score it once.

## Rebuilding `phi-lexicon.js`

`lexicon-build/` holds the scripts that produced `phi-lexicon.js`: an English word list from the
`wordfreq` Python package (top 60k words, intersected with `/usr/share/dict/words`, with name and
city words removed), plus `medical-words.txt` and `med-extra.txt` for clinical vocabulary. To keep
a clinical word from being masked, add it to `med-extra.txt` and regenerate; never add a person's name.
