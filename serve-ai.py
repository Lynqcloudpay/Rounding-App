#!/usr/bin/env python3
"""
Rounding List — HTTPS server + AI dictation bridge.

Serves the app over HTTPS (so the iPad can install it offline) AND exposes:

    POST /transcribe   (audio blob → local Whisper → Anthropic / NVIDIA NIM / OpenRouter / Ollama Cloud → structured JSON)

The bridge is the ONLY thing that talks to the network. The app on the iPad
posts audio to it over the LAN; the Mac transcribes locally with whisper.cpp
(audio never leaves the Mac), then sends the *transcript text* to Anthropic,
NVIDIA NIM, OpenRouter, or Ollama Cloud for parsing into fields. The structured JSON comes back to the
iPad, which shows a preview the user accepts before anything is written.

Prereqs (installed by setup-ai.command, run once):
  - whisper.cpp  (brew install whisper-cpp)
  - ffmpeg       (brew install ffmpeg)
  - .anthropic_key, .nvidia_key, .openrouter_key, and/or .ollama_key (API key file(s), chmod 600)
  - .ai-config.json (auto-written by setup-ai.command; you can edit provider/model/path)
"""
import http.server
import ssl
import os
import subprocess
import sys
import json
import urllib.request
import urllib.error
import tempfile
import shutil
import re
import threading
import mimetypes

PORT = 8443
DIR = os.path.dirname(os.path.abspath(__file__))
CERT = os.path.join(DIR, "cert.pem")
KEY  = os.path.join(DIR, "key.pem")
KEYFILE  = os.path.join(DIR, ".ollama_key")
NVIDIA_KEYFILE = os.path.join(DIR, ".nvidia_key")
OPENROUTER_KEYFILE = os.path.join(DIR, ".openrouter_key")
ANTHROPIC_KEYFILE = os.path.join(DIR, ".anthropic_key")
ANTHROPIC_VERSION = "2023-06-01"
ANTHROPIC_DEFAULT_BASE_URL = "https://api.anthropic.com"
NVIDIA_DEFAULT_URL = "https://integrate.api.nvidia.com/v1/chat/completions"
NVIDIA_DEFAULT_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b"
CFGFILE  = os.path.join(DIR, ".ai-config.json")

DEFAULT_CFG = {
    "provider": "auto",
    "anthropic_base_url": ANTHROPIC_DEFAULT_BASE_URL,
    "anthropic_custom_headers": "",
    "anthropic_model": "claude-sonnet-4-5",
    "nvidia_url": NVIDIA_DEFAULT_URL,
    "nvidia_model": NVIDIA_DEFAULT_MODEL,
    "openrouter_url": "https://openrouter.ai/api/v1/chat/completions",
    "openrouter_custom_headers": "",
    "openrouter_model": "google/gemini-2.5-flash",
    "ollama_url": "https://api.ollama.com/v1/chat/completions",
    "model": "glm-5.3-flash:cloud",
    "whisper_model": os.path.join(DIR, ".models", "ggml-small.en.bin"),
}


def parse_custom_headers(raw, base_url=""):
    """Parse ANTHROPIC_CUSTOM_HEADERS (newline 'Name: value', '=' pair, JSON, dict, or raw Charterward key)."""
    out = {}
    if not raw:
        return out
    if isinstance(raw, dict):
        for k, v in raw.items():
            name = str(k or "").strip()
            val = re.sub(r'^["\']+|["\']+$', "", str(v if v is not None else "").strip()).strip()
            if name and val:
                out[name] = val
        return out
    s = str(raw).strip()
    if not s:
        return out
    s = re.sub(r"^(?:export\s+ANTHROPIC_CUSTOM_HEADERS|default_headers)\s*=\s*", "", s, flags=re.I).strip()
    s = re.sub(r'^["\']+|["\']+$', "", s).strip()
    if s.startswith("{"):
        for candidate in (s, re.sub(r"'([^'\\]*(?:\\.[^'\\]*)*)'", r'"\1"', s)):
            try:
                obj = json.loads(candidate)
                if isinstance(obj, dict):
                    return parse_custom_headers(obj, base_url)
            except Exception:
                pass
    for line in s.splitlines():
        trimmed = line.strip()
        if not trimmed:
            continue
        sep = ":" if ":" in trimmed else ("=" if "=" in trimmed else None)
        if sep:
            name, val = trimmed.split(sep, 1)
            name = name.strip()
            val = re.sub(r'^["\']+|["\']+$', "", val.strip()).strip()
            if name and val:
                out[name] = val
        elif re.search(r"charterward", str(base_url or ""), re.I) and not re.search(r"\s", trimmed):
            out["x-charterward-key"] = trimmed
    return out


def normalize_openai_chat_url(raw):
    """Normalize an OpenRouter or OpenAI-compatible chat/completions URL."""
    u = (raw or "").strip()
    if not u:
        return "https://openrouter.ai/api/v1/chat/completions"
    u = re.sub(r"^(?:export\s+(?:OPENAI_BASE_URL|OPENROUTER_BASE_URL|OPENAI_API_BASE|NVIDIA_BASE_URL|NVIDIA_API_BASE)|base_url)\s*=\s*", "", u, flags=re.I).strip()
    u = re.sub(r'^["\']+|["\']+$', "", u).strip().rstrip("/")
    if not u:
        return "https://openrouter.ai/api/v1/chat/completions"
    if re.search(r"/chat/completions$", u, flags=re.I):
        return u
    if re.match(r"^https?://integrate\.api\.nvidia\.com$", u, flags=re.I):
        return u + "/v1/chat/completions"
    return u + "/chat/completions"


def normalize_nvidia_chat_url(raw):
    """Normalize an NVIDIA NIM chat/completions URL."""
    u = (raw or "").strip()
    if not u:
        return NVIDIA_DEFAULT_URL
    return normalize_openai_chat_url(u)


def strip_thinking_tags(text):
    """Strip <think>...</think> reasoning blocks emitted by reasoning models."""
    return re.sub(r"<think>.*?</think>", "", str(text or ""), flags=re.I | re.S).strip()


def normalize_anthropic_base_url(raw):
    """Normalize an Anthropic base URL (strips quotes, prefixes, trailing /, /v1, or /v1/messages)."""
    u = (raw or "").strip()
    if not u:
        return ANTHROPIC_DEFAULT_BASE_URL
    u = re.sub(r"^(?:export\s+ANTHROPIC_BASE_URL|base_url)\s*=\s*", "", u, flags=re.I).strip()
    u = re.sub(r'^["\']+|["\']+$', "", u).strip().rstrip("/")
    if not u:
        return ANTHROPIC_DEFAULT_BASE_URL
    u = re.sub(r"/v1/messages$", "", u, flags=re.I)
    u = re.sub(r"/v1$", "", u, flags=re.I)
    u = u.rstrip("/")
    return u or ANTHROPIC_DEFAULT_BASE_URL


def load_cfg():
    cfg = dict(DEFAULT_CFG)
    if os.path.exists(CFGFILE):
        try:
            with open(CFGFILE) as f:
                cfg.update(json.load(f))
        except Exception as e:
            print("WARN: bad .ai-config.json:", e, file=sys.stderr)
    cfg["provider"]           = os.environ.get("AI_PROVIDER", cfg.get("provider", "auto")).strip().lower() or "auto"
    raw_ant_base              = (
        os.environ.get("ANTHROPIC_BASE_URL")
        or os.environ.get("ANTHROPIC_URL")
        or cfg.get("anthropic_base_url")
        or cfg.get("anthropic_url")
        or ANTHROPIC_DEFAULT_BASE_URL
    )
    cfg["anthropic_base_url"] = normalize_anthropic_base_url(raw_ant_base)
    if "ANTHROPIC_CUSTOM_HEADERS" in os.environ:
        cfg["anthropic_custom_headers"] = os.environ["ANTHROPIC_CUSTOM_HEADERS"]
    else:
        cfg["anthropic_custom_headers"] = cfg.get("anthropic_custom_headers", "")
    cfg["anthropic_model"]    = os.environ.get("ANTHROPIC_MODEL", cfg["anthropic_model"])
    raw_nv_url = os.environ.get("NVIDIA_URL") or os.environ.get("NVIDIA_BASE_URL") or cfg.get("nvidia_url", NVIDIA_DEFAULT_URL)
    cfg["nvidia_url"]         = normalize_nvidia_chat_url(raw_nv_url)
    cfg["nvidia_model"]       = os.environ.get("NVIDIA_MODEL", cfg.get("nvidia_model", NVIDIA_DEFAULT_MODEL))
    cfg["openrouter_url"]     = normalize_openai_chat_url(os.environ.get("OPENROUTER_URL", cfg["openrouter_url"]))
    if "OPENROUTER_CUSTOM_HEADERS" in os.environ:
        cfg["openrouter_custom_headers"] = os.environ["OPENROUTER_CUSTOM_HEADERS"]
    else:
        cfg["openrouter_custom_headers"] = cfg.get("openrouter_custom_headers", "")
    cfg["openrouter_model"]   = os.environ.get("OPENROUTER_MODEL", cfg["openrouter_model"])
    cfg["ollama_url"]         = os.environ.get("OLLAMA_URL", cfg["ollama_url"])
    cfg["model"]              = os.environ.get("OLLAMA_MODEL", cfg["model"])
    cfg["whisper_model"]      = os.environ.get("WHISPER_MODEL", cfg["whisper_model"])
    wb = os.environ.get("WHISPER_BIN") or cfg.get("whisper_bin") \
         or shutil.which("whisper-cli") or shutil.which("whisper") \
         or "/opt/homebrew/bin/whisper-cli"
    cfg["whisper_bin"] = wb
    return cfg


CFG = load_cfg()
mimetypes.add_type("application/x-x509-ca-cert", ".pem")
mimetypes.add_type("application/javascript", ".mjs")


SYSTEM_PROMPT = (
    "You are an expert cardiologist and clinical rounding AI assistant. You parse a "
    "cardiologist's spoken chart review into a structured JSON object describing fields to fill on a "
    "rounding card with high cardiology fidelity. Return ONLY a JSON object — no prose, no markdown fences.\n\n"
    "CARDIOLOGY TERMINOLOGY & PHONETIC NORMALIZATION:\n"
    "- Coronary: 'non-stemi'/'n stemmy'/'instemi' → NSTEMI; 'stemi'/'stemmy' → STEMI; 'cabbage' → CABG (LIMA-LAD, SVG); "
    "'des' → DES; 'bms' → BMS; 'pci' → PCI; 'cto' → CTO; Vessels: LM, LAD (prox/mid/dist, D1, D2), LCx (OM1/OM2), RCA (PDA/PLV); DAPT.\n"
    "- Heart Failure: 'hef-ref'/'hf ref' → HFrEF; 'hef-pef'/'hf pef' → HFpEF; HFmrEF; ICM, NICM, DCM, HCM/HOCM, Cardiac Amyloidosis (ATTR/AL), Takotsubo; "
    "NYHA I-IV; Shock: Cardiogenic shock SCAI A-E; Impella (CP/5.5), IABP, ECMO, LVAD (HeartMate 3); RHC ('swan', 'wedge'/PCWP, CO/CI, PVR, SVR).\n"
    "- EP: 'a-fib'/'afib' → AFib; 'a-flutter' → A-Flutter; 'rvr' → RVR; 'v-tach'/'vtach' → VT; 'v-fib' → VF; SVT (AVNRT/AVRT/WPW); "
    "AV block (1st deg, Mobitz I/II, 3rd deg/CHB), LBBB, RBBB, LAFB, BiV/CRT-D, PPM, ICD, PVI ablation, DCCV, Watchman/LAAC.\n"
    "- Valvular / Structural: 'tavor'/'tav-r' → TAVR; SAVR, TMVR; 'mitraclip' → MitraClip (TEER); AS, AR/AI, MR, MS, TR; PFO/ASD; Endocarditis (IE).\n"
    "- Pharmacology / GDMT Dosing: Entresto (24/26, 49/51, 97/103 BID), Carvedilol (Coreg 3.125-25 BID), Metoprolol succinate (Toprol XL 25-200 daily), "
    "Spironolactone (12.5-50 daily), Eplerenone (25-50 daily), Farxiga/Jardiance (10/25 daily), Lasix (20-80 IV/PO/gtt), Bumex (0.5-2), Demadex, Zaroxolyn, "
    "Eliquis (2.5/5 BID), Xarelto (15/20 daily), Warfarin, Heparin gtt, Lovenox, ASA (81/325), Plavix (75), Brilinta (90 BID), Amiodarone (200/400/gtt), "
    "Diltiazem CD/gtt, Levophed gtt, Milrinone gtt, Dobutamine gtt, Vasopressin gtt, Nicardipine gtt, Clevidipine gtt, Nitroglycerin.\n\n"
    "Use these keys; omit any you did not hear:\n"
    '  "oneliner": string — high-yield concise cardiology sign-out summary (~15-20 words, e.g. "NSTEMI s/p DES to LAD, EF 35%, c/p resolved, on DAPT + GDMT")\n'
    '  "consult": string — consult reason (e.g. "chest pain / NSTEMI", "HF exacerbation", "syncope / AS eval")\n'
    '  "pmh": array of short strings — past medical history with standard cardiology abbreviations (e.g. ["HFrEF 30%","CAD s/p CABG","AFib","HTN","DM2"])\n'
    '  "medsAdd": array of strings — medications with dose AND frequency EXACTLY as spoken (e.g. ["Entresto 49/51 BID","Carvedilol 25 BID","Farxiga 10 daily","Lasix 40 BID"]). Keep brand names as spoken.\n'
    '  "drips": string — active drips if any (e.g. "heparin gtt · furosemide gtt")\n'
    '  "code": string — code status if mentioned (e.g. "Full code", "DNR", "DNR/DNI", "CMO")\n'
    '  "tele": boolean — true if on telemetry mentioned\n'
    '  "echo": {"date":"YYYY-MM-DD" or year, "ef":"EF 35%", "note":"key findings e.g. severe AS, mod MR, PASP 45"}\n'
    '  "cath": {"date":"YYYY-MM-DD" or year, "note":"finding e.g. 90% prox LAD s/p DES, 70% RCA"}\n'
    '  "labs": {"cr":string,"tn":string,"bnp":string,"ekg":string} — only mentioned labs; ekg as a concise phrase\n'
    '  "todos": array of strings — forward-looking plan items (e.g. ["Follow serial troponins","TTE tomorrow AM","Titrate Entresto"])\n'
    '  "log": array of strings — events completed today (e.g. ["Cath completed — DES to LAD","Echo performed — EF 35%"])\n'
    "Rules: convert spoken dates to ISO (April 1st → YYYY-04-01 using current year; 'last year' → previous year). "
    "Preserve patient names, identifiers, or pseudonymized tokens verbatim exactly as given (do not alter spelling or translate) so privacy gateways can restore them accurately. "
    "Preserve clinical meaning with cardiology precision. ALWAYS include medication dose and frequency. Do NOT invent values."
)

# --- Medical vocabulary prompt for Whisper initial context ---
# Priming Whisper with domain-specific terms dramatically improves recognition
# of medical jargon, drug names, and cardiology abbreviations.
WHISPER_MEDICAL_PROMPT = (
    "NSTEMI, STEMI, HFrEF, HFpEF, AFib, atrial fibrillation, RVR, "
    "CABG, TAVR, SAVR, PCI, DES, BMS, catheterization, echocardiogram, "
    "ejection fraction, troponin, BNP, NT-proBNP, creatinine, "
    "LAD, LCx, RCA, left main, LIMA, SVG, DAPT, CTO, "
    "Entresto, sacubitril, valsartan, Carvedilol, Coreg, Metoprolol, "
    "Toprol, Lopressor, Spironolactone, Aldactone, Eplerenone, "
    "Farxiga, dapagliflozin, Jardiance, empagliflozin, "
    "Lasix, furosemide, Bumex, bumetanide, Demadex, torsemide, "
    "Zaroxolyn, metolazone, Eliquis, apixaban, Xarelto, rivaroxaban, "
    "Warfarin, Coumadin, heparin, Lovenox, enoxaparin, "
    "Plavix, clopidogrel, Brilinta, ticagrelor, Effient, prasugrel, "
    "Amiodarone, Sotalol, Flecainide, Diltiazem, Cardizem, Digoxin, "
    "milrinone, dobutamine, Levophed, norepinephrine, vasopressin, "
    "Nicardipine, Cardene, Clevidipine, Cleviprex, nitroglycerin, "
    "pacemaker, defibrillator, ICD, CRT, BiV, ablation, cardioversion, "
    "DCCV, Watchman, LAAC, MitraClip, TEER, Impella, IABP, ECMO, LVAD, "
    "cardiogenic shock, SCAI, Swan-Ganz, PCWP, wedge pressure, "
    "cardiac output, cardiac index, PVR, SVR, "
    "aortic stenosis, mitral regurgitation, tricuspid regurgitation, "
    "LBBB, RBBB, VT, ventricular tachycardia, VF, ventricular fibrillation, "
    "NYHA, orthopnea, PND, JVD, peripheral edema, dyspnea on exertion"
)

# --- Server-side learned corrections store ---
# Persists corrections across server restarts in a JSON file.
LEARN_FILE = os.path.join(DIR, ".ai-learn.json")

def load_learned():
    """Load server-side learned corrections and vocabulary."""
    try:
        if os.path.exists(LEARN_FILE):
            return json.load(open(LEARN_FILE))
    except Exception as e:
        print(f"WARN: Could not load {LEARN_FILE}: {e}", file=sys.stderr)
    return {"corrections": [], "vocab": [], "transcript_fixes": []}


def save_learned(data):
    """Persist learned data to disk."""
    try:
        with open(LEARN_FILE, "w") as f:
            json.dump(data, f)
    except Exception as e:
        print(f"WARN: Could not save {LEARN_FILE}: {e}", file=sys.stderr)


def build_whisper_prompt(client_vocab=None):
    """Build Whisper initial prompt from base medical vocab + learned terms + client vocab."""
    parts = [WHISPER_MEDICAL_PROMPT]
    learned = load_learned()
    if learned.get("vocab"):
        parts.append(", ".join(learned["vocab"][:80]))
    if client_vocab:
        parts.append(client_vocab)
    return ". ".join(parts)


def build_learned_context():
    """Build learned corrections context to append to the Ollama system prompt."""
    learned = load_learned()
    lines = []
    if learned.get("corrections"):
        top = sorted(learned["corrections"], key=lambda c: c.get("count", 1), reverse=True)[:30]
        if top:
            lines.append("\nLEARNED CORRECTIONS FROM THIS USER:")
            for c in top:
                lines.append(f'  "{c["raw"]}" → "{c["corrected"]}" ({c.get("field","")}, {c.get("count",1)}x)')
    if learned.get("vocab"):
        lines.append("\nUSER'S FREQUENTLY USED TERMS:")
        lines.append("  " + " · ".join(learned["vocab"][:50]))
    return "\n".join(lines) if lines else ""


def pre_process_transcript(text):
    """Apply high-confidence learned text replacements to the raw transcript."""
    learned = load_learned()
    for fix in learned.get("transcript_fixes", []):
        if fix.get("count", 0) >= 2:
            try:
                text = re.sub(
                    r'\b' + re.escape(fix["raw"]) + r'\b',
                    fix["corrected"],
                    text,
                    flags=re.IGNORECASE
                )
            except re.error:
                pass
    return text


def read_key_file(path):
    """Read and strip an API key file if present."""
    try:
        if path and os.path.exists(path):
            with open(path) as f:
                return f.read().strip()
    except Exception:
        pass
    return ""


def get_configured_providers(cfg=None):
    """Return ordered list of configured AI providers (Anthropic, NVIDIA NIM, OpenRouter, and/or Ollama Cloud)."""
    c = cfg or CFG
    ant_key = os.environ.get("ANTHROPIC_API_KEY", "").strip() or read_key_file(ANTHROPIC_KEYFILE)
    nv_key  = os.environ.get("NVIDIA_API_KEY", "").strip() or read_key_file(NVIDIA_KEYFILE)
    or_key  = os.environ.get("OPENROUTER_API_KEY", "").strip() or read_key_file(OPENROUTER_KEYFILE)
    ol_key  = os.environ.get("OLLAMA_API_KEY", "").strip() or read_key_file(KEYFILE)

    # Smart prefix recovery if a key was placed in another provider's file
    if not ant_key and nv_key.lower().startswith("sk-ant-"):
        ant_key, nv_key = nv_key, ""
    if not ant_key and or_key.lower().startswith("sk-ant-"):
        ant_key, or_key = or_key, ""
    if not ant_key and ol_key.lower().startswith("sk-ant-"):
        ant_key, ol_key = ol_key, ""
    if not nv_key and ant_key.lower().startswith("nvapi-"):
        nv_key, ant_key = ant_key, ""
    if not nv_key and or_key.lower().startswith("nvapi-"):
        nv_key, or_key = or_key, ""
    if not nv_key and ol_key.lower().startswith("nvapi-"):
        nv_key, ol_key = ol_key, ""
    if not or_key and ant_key.lower().startswith("sk-or-"):
        or_key, ant_key = ant_key, ""
    if not or_key and nv_key.lower().startswith("sk-or-"):
        or_key, nv_key = nv_key, ""
    if not or_key and ol_key.lower().startswith("sk-or-"):
        or_key, ol_key = ol_key, ""

    by_id = {}
    ant_base = normalize_anthropic_base_url(
        c.get("anthropic_base_url") or c.get("anthropic_url") or ANTHROPIC_DEFAULT_BASE_URL
    )
    ant_headers = parse_custom_headers(c.get("anthropic_custom_headers", ""), ant_base)
    if ant_key or (ant_base != ANTHROPIC_DEFAULT_BASE_URL and ant_headers):
        by_id["anthropic"] = {
            "id": "anthropic",
            "label": "Anthropic",
            "base_url": ant_base,
            "url": ant_base + "/v1/messages",
            "key": ant_key,
            "custom_headers": ant_headers,
            "model": c["anthropic_model"],
        }
    if nv_key:
        by_id["nvidia"] = {
            "id": "nvidia",
            "label": "NVIDIA NIM",
            "url": normalize_nvidia_chat_url(c.get("nvidia_url", NVIDIA_DEFAULT_URL)),
            "key": nv_key,
            "custom_headers": {},
            "model": c.get("nvidia_model") or NVIDIA_DEFAULT_MODEL,
        }
    or_url = normalize_openai_chat_url(c.get("openrouter_url", ""))
    or_headers = parse_custom_headers(c.get("openrouter_custom_headers", ""), or_url)
    if or_key or (or_url != "https://openrouter.ai/api/v1/chat/completions" and or_headers):
        by_id["openrouter"] = {
            "id": "openrouter",
            "label": "OpenRouter",
            "url": or_url,
            "key": or_key,
            "custom_headers": or_headers,
            "model": c["openrouter_model"],
        }
    if ol_key:
        by_id["ollama"] = {
            "id": "ollama",
            "label": "Ollama Cloud",
            "url": c["ollama_url"],
            "key": ol_key,
            "model": c["model"],
        }

    default_order = ["anthropic", "nvidia", "openrouter", "ollama"]
    pref = (c.get("provider") or "auto").strip().lower()
    if pref != "auto" and pref in by_id:
        order = [pref] + [pid for pid in default_order if pid != pref]
    else:
        order = default_order
    return [by_id[pid] for pid in order if pid in by_id]


def call_llm(full_prompt, transcript_text, cfg=None):
    """Send transcript to configured AI provider(s) with automatic fallback."""
    providers = get_configured_providers(cfg)
    if not providers:
        raise RuntimeError(
            "No AI API key found. Paste an Anthropic key into .anthropic_key, "
            "an NVIDIA NIM key into .nvidia_key, an OpenRouter key into .openrouter_key, "
            "or an Ollama Cloud key into .ollama_key."
        )

    errors = []
    for idx, prov in enumerate(providers):
        is_anthropic = prov["id"] == "anthropic"
        user_msg = 'Transcript:\n"""\n' + transcript_text + '\n"""\nReturn the JSON object now.'

        if is_anthropic:
            try:
                try:
                    import anthropic as anthropic_sdk
                except ImportError:
                    anthropic_sdk = None

                if anthropic_sdk is not None:
                    raw_custom = dict(prov.get("custom_headers") or {})
                    lower_keys = {k.lower() for k in raw_custom}
                    default_headers = dict(raw_custom)
                    if "anthropic-version" not in lower_keys:
                        default_headers["anthropic-version"] = ANTHROPIC_VERSION
                    if prov["key"] and "x-api-key" not in lower_keys:
                        default_headers["x-api-key"] = prov["key"]
                    sdk_kwargs = {
                        "api_key": prov["key"] or "gateway-managed",
                        "base_url": prov["base_url"],
                        "default_headers": default_headers,
                        "max_retries": 0,
                        "timeout": 90.0,
                    }
                    client = anthropic_sdk.Anthropic(**sdk_kwargs)
                    resp_msg = client.messages.create(
                        model=prov["model"],
                        max_tokens=4096,
                        temperature=0.1,
                        system=full_prompt,
                        messages=[{"role": "user", "content": user_msg}],
                    )
                    blocks = getattr(resp_msg, "content", []) or []
                    content = "\n".join(
                        getattr(b, "text", "") for b in blocks
                        if getattr(b, "type", None) == "text"
                    ).strip()
                else:
                    headers = {
                        "anthropic-version": ANTHROPIC_VERSION,
                        "content-type": "application/json",
                    }
                    if prov["key"]:
                        headers["x-api-key"] = prov["key"]
                    headers.update(prov.get("custom_headers") or {})
                    payload = {
                        "model": prov["model"],
                        "max_tokens": 4096,
                        "temperature": 0.1,
                        "system": full_prompt,
                        "messages": [{"role": "user", "content": user_msg}],
                    }
                    req = urllib.request.Request(
                        prov["url"], data=json.dumps(payload).encode(), headers=headers
                    )
                    try:
                        with urllib.request.urlopen(req, timeout=90) as resp:
                            data = json.loads(resp.read().decode())
                    except urllib.error.HTTPError as e:
                        err_body = e.read().decode(errors="replace")
                        raise RuntimeError(f"{prov['label']} error {e.code}: {err_body[:300]}")
                    blocks = data.get("content", [])
                    content = "\n".join(
                        b.get("text", "") for b in blocks
                        if isinstance(b, dict) and b.get("type") == "text"
                    ).strip()

                m = re.search(r"\{.*\}", content, re.S)
                fields = json.loads(m.group(0)) if m else json.loads(content)
                return fields, prov["id"]
            except Exception as e:
                errors.append(str(e))
                if idx < len(providers) - 1:
                    print(f"[AI] {prov['label']} failed ({e}); trying fallback provider", file=sys.stderr)
                continue

        or_custom = prov.get("custom_headers") or {}
        lower_or = {k.lower() for k in or_custom}
        headers = {"Content-Type": "application/json"}
        if prov["key"] and "authorization" not in lower_or:
            headers["Authorization"] = "Bearer " + prov["key"]
        if prov["id"] == "openrouter" and "openrouter.ai" in prov["url"].lower():
            if "http-referer" not in lower_or:
                headers["HTTP-Referer"] = "https://rounding-list-app.surge.sh"
            if "x-title" not in lower_or:
                headers["X-Title"] = "Rounding List"
        headers.update(or_custom)

        def send_request(use_json_format=True, use_fast_nvidia=True):
            payload = {
                "model": prov["model"],
                "messages": [
                    {"role": "system", "content": full_prompt},
                    {"role": "user", "content": user_msg},
                ],
                "stream": False,
                "temperature": 0.1,
            }
            if prov["id"] == "nvidia":
                payload["max_tokens"] = 4096
                if use_fast_nvidia:
                    payload["chat_template_kwargs"] = {"enable_thinking": False}
            if use_json_format and prov["id"] != "nvidia":
                payload["response_format"] = {"type": "json_object"}
            req = urllib.request.Request(
                prov["url"], data=json.dumps(payload).encode(), headers=headers
            )
            with urllib.request.urlopen(req, timeout=90) as resp:
                return json.loads(resp.read().decode())

        def extract_openai_text(resp_data):
            msg = (resp_data.get("choices") or [{}])[0].get("message") or {}
            def read_part(val):
                if isinstance(val, str):
                    return val
                if isinstance(val, list):
                    return "\n".join(
                        p if isinstance(p, str) else str(p.get("text") or p.get("content") or "")
                        for p in val
                    )
                return ""
            primary = strip_thinking_tags(read_part(msg.get("content")))
            if primary:
                return primary
            return strip_thinking_tags(read_part(msg.get("reasoning_content")) or read_part(msg.get("reasoning")))

        try:
            try:
                data = send_request(True, True)
            except urllib.error.HTTPError as e:
                err_body = e.read().decode(errors="replace")
                if e.code == 400 and re.search(
                    r"chat_template_kwargs|enable_thinking|response_format|json_object|structured|not supported|unsupported|unknown|unrecognized|extra", err_body, re.I
                ):
                    data = send_request(False, False)
                else:
                    raise RuntimeError(f"{prov['label']} error {e.code}: {err_body[:300]}")

            content = extract_openai_text(data)
            if not content and prov["id"] == "nvidia":
                data = send_request(False, False)
                content = extract_openai_text(data)
            m = re.search(r"\{.*\}", content, re.S)
            fields = json.loads(m.group(0)) if m else json.loads(content)
            return fields, prov["id"]
        except Exception as e:
            errors.append(str(e))
            if idx < len(providers) - 1:
                print(f"[AI] {prov['label']} failed ({e}); trying fallback provider", file=sys.stderr)

    raise RuntimeError(" | Fallback: ".join(errors) if len(errors) > 1 else errors[0])


def transcribe(audio_bytes, mime, client_vocab=None):
    if not get_configured_providers():
        return {"error": "No AI API key in .anthropic_key, .nvidia_key, .openrouter_key, or .ollama_key. Run setup-ai.command and paste any key, then restart start-ai.command."}

    # 1) decode any container → 16 kHz mono wav with ffmpeg
    with tempfile.TemporaryDirectory() as td:
        ext = ".webm" if "webm" in (mime or "") else (".mp4" if "mp4" in (mime or "") else ".bin")
        ain = os.path.join(td, "in" + ext)
        wav = os.path.join(td, "out.wav")
        with open(ain, "wb") as f:
            f.write(audio_bytes)
        r = subprocess.run(
            ["ffmpeg", "-y", "-i", ain, "-ar", "16000", "-ac", "1",
             "-c:a", "pcm_s16le", wav],
            capture_output=True,
        )
        if not os.path.exists(wav):
            return {"error": "ffmpeg could not decode the audio. Is ffmpeg installed? "
                             + r.stderr.decode()[-300:]}

        # 2) local Whisper — audio never leaves the Mac
        #    Uses --prompt to prime the decoder with medical/cardiology vocabulary
        #    for dramatically better recognition of drug names and clinical terms.
        wb = CFG["whisper_bin"]
        if not os.path.exists(wb):
            for cand in ("whisper-cli", "whisper"):
                p = shutil.which(cand)
                if p:
                    wb = p
                    break
        if not os.path.exists(wb):
            return {"error": "whisper binary not found. Run setup-ai.command (brew install whisper-cpp)."}
        wm = CFG["whisper_model"]
        if not os.path.exists(wm):
            return {"error": f"Whisper model not found at {wm}. Run setup-ai.command to download it."}

        # Build the medical vocabulary prompt for Whisper
        whisper_prompt = build_whisper_prompt(client_vocab)

        # Run Whisper with medical prompt + optimized params for accuracy
        whisper_cmd = [
            wb, "-m", wm, "-f", wav, "-nt", "--no-prints",
            "--prompt", whisper_prompt,
            "--beam-size", "8",            # wider beam = more accurate
            "--best-of", "5",              # consider more candidates
            "--entropy-thold", "2.8",      # more lenient on uncertain segments
            "--no-speech-thold", "0.5",    # more sensitive to speech
        ]
        r = subprocess.run(whisper_cmd, capture_output=True, text=True)
        text = r.stdout.strip()
        if not text:
            # fall back without --no-prints (older builds)
            whisper_cmd_fallback = [
                wb, "-m", wm, "-f", wav, "-nt",
                "--prompt", whisper_prompt,
            ]
            r = subprocess.run(whisper_cmd_fallback, capture_output=True, text=True)
            text = r.stdout.strip()
        if not text:
            return {"error": "Whisper produced no transcript. " + r.stderr[-200:]}

    # 2.5) Pre-process transcript with learned text corrections
    raw_text = text
    text = pre_process_transcript(text)
    if text != raw_text:
        print(f"[Learn] Pre-processed transcript: {raw_text[:80]}... → {text[:80]}...")

    # 3) OpenRouter / Ollama Cloud parses the transcript → structured JSON
    #    Append learned corrections context to system prompt
    learned_context = build_learned_context()
    full_prompt = SYSTEM_PROMPT + learned_context

    try:
        fields, prov_id = call_llm(full_prompt, text)
        return {"transcript": text, "fields": fields, "provider": prov_id}
    except Exception as e:
        return {"error": str(e), "transcript": text}


def proxy_anthropic_request(body_dict):
    """Handle POST /api/anthropic locally (mirrors Vercel's api/anthropic.js)."""
    messages = body_dict.get("messages")
    if not isinstance(messages, list) or not messages:
        return 400, {"error": {"message": "messages array is required."}}

    base_url = normalize_anthropic_base_url(body_dict.get("baseURL") or ANTHROPIC_DEFAULT_BASE_URL)
    if not re.match(r"^https?://", base_url, re.I):
        return 400, {"error": {"message": "Invalid Anthropic base URL."}}

    api_key = str(body_dict.get("apiKey") or "").strip()
    custom_headers = parse_custom_headers(body_dict.get("customHeaders") or {}, base_url)
    if not api_key and not custom_headers:
        return 400, {"error": {"message": "Provide an Anthropic API key or gateway custom header."}}

    model = str(body_dict.get("model") or "claude-sonnet-4-5").strip() or "claude-sonnet-4-5"
    max_tokens = int(body_dict.get("max_tokens") or 4096)
    temperature = body_dict.get("temperature")
    system_prompt = body_dict.get("system")

    lower_keys = {k.lower() for k in custom_headers}
    try:
        import anthropic as anthropic_sdk
    except ImportError:
        anthropic_sdk = None

    if anthropic_sdk is not None:
        default_headers = dict(custom_headers)
        if "anthropic-version" not in lower_keys:
            default_headers["anthropic-version"] = ANTHROPIC_VERSION
        if api_key and "x-api-key" not in lower_keys:
            default_headers["x-api-key"] = api_key
        try:
            client = anthropic_sdk.Anthropic(
                api_key=api_key or "gateway-managed",
                base_url=base_url,
                default_headers=default_headers,
                max_retries=0,
                timeout=55.0,
            )
            kwargs = {
                "model": model,
                "max_tokens": max_tokens,
                "messages": messages,
            }
            if isinstance(temperature, (int, float)):
                kwargs["temperature"] = temperature
            if system_prompt:
                kwargs["system"] = system_prompt
            resp_msg = client.messages.create(**kwargs)
            if hasattr(resp_msg, "model_dump"):
                return 200, resp_msg.model_dump()
            blocks = getattr(resp_msg, "content", []) or []
            return 200, {
                "content": [
                    {"type": getattr(b, "type", "text"), "text": getattr(b, "text", "")}
                    for b in blocks
                ]
            }
        except Exception as e:
            status = getattr(e, "status_code", None) or getattr(e, "status", None) or 502
            return int(status), {"error": {"message": str(e)}}

    headers = {
        "anthropic-version": ANTHROPIC_VERSION,
        "content-type": "application/json",
    }
    if api_key:
        headers["x-api-key"] = api_key
    headers.update(custom_headers)
    payload = {
        "model": model,
        "max_tokens": max_tokens,
        "messages": messages,
    }
    if isinstance(temperature, (int, float)):
        payload["temperature"] = temperature
    if system_prompt:
        payload["system"] = system_prompt

    req = urllib.request.Request(
        base_url + "/v1/messages", data=json.dumps(payload).encode(), headers=headers
    )
    try:
        with urllib.request.urlopen(req, timeout=55) as resp:
            return 200, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        err_txt = e.read().decode(errors="replace")
        try:
            return e.code, json.loads(err_txt)
        except Exception:
            return e.code, {"error": {"message": err_txt[:300]}}
    except Exception as e:
        return 502, {"error": {"message": str(e)}}


def proxy_openai_request(body_dict):
    """Handle POST /api/openai locally (mirrors Vercel's api/openai.js)."""
    messages = body_dict.get("messages")
    if not isinstance(messages, list) or not messages:
        return 400, {"error": {"message": "messages array is required."}}

    target_url = normalize_openai_chat_url(body_dict.get("baseURL") or "")
    if not re.match(r"^https?://", target_url, re.I):
        return 400, {"error": {"message": "Invalid OpenAI/OpenRouter URL."}}

    api_key = str(body_dict.get("apiKey") or "").strip()
    custom_headers = parse_custom_headers(body_dict.get("customHeaders") or {}, target_url)
    if not api_key and not custom_headers:
        return 400, {"error": {"message": "Provide an API key or gateway custom header."}}

    lower_keys = {k.lower() for k in custom_headers}
    headers = {"Content-Type": "application/json"}
    if api_key and "authorization" not in lower_keys:
        headers["Authorization"] = "Bearer " + api_key
    if "openrouter.ai" in target_url.lower():
        if "http-referer" not in lower_keys:
            headers["HTTP-Referer"] = "https://rounding-list-app.vercel.app"
        if "x-title" not in lower_keys:
            headers["X-Title"] = "Rounding List"
    headers.update(custom_headers)

    def send_once(use_rf=True, use_tk=True):
        payload = {
            "model": str(body_dict.get("model") or "google/gemini-2.5-flash").strip() or "google/gemini-2.5-flash",
            "messages": messages,
            "stream": False,
        }
        if isinstance(body_dict.get("temperature"), (int, float)):
            payload["temperature"] = body_dict["temperature"]
        if body_dict.get("max_tokens"):
            payload["max_tokens"] = int(body_dict["max_tokens"])
        if use_rf and body_dict.get("response_format"):
            payload["response_format"] = body_dict["response_format"]
        if use_tk and isinstance(body_dict.get("chat_template_kwargs"), dict):
            payload["chat_template_kwargs"] = body_dict["chat_template_kwargs"]
        req = urllib.request.Request(target_url, data=json.dumps(payload).encode(), headers=headers)
        with urllib.request.urlopen(req, timeout=58) as resp:
            return 200, json.loads(resp.read().decode())

    try:
        try:
            return send_once(True, True)
        except urllib.error.HTTPError as e:
            err_txt = e.read().decode(errors="replace")
            if e.code == 400 and (body_dict.get("response_format") or body_dict.get("chat_template_kwargs")) and re.search(
                r"chat_template_kwargs|enable_thinking|response_format|json_object|structured|not supported|unsupported|unknown|unrecognized|extra", err_txt, re.I
            ):
                return send_once(False, False)
            try:
                return e.code, json.loads(err_txt)
            except Exception:
                return e.code, {"error": {"message": err_txt[:300]}}
    except Exception as e:
        return 502, {"error": {"message": str(e)}}


def proxy_models_request(body_dict):
    """Handle POST /api/models locally (mirrors Vercel's api/models.js)."""
    prov = str(body_dict.get("provider") or "").strip().lower()
    api_key = str(body_dict.get("apiKey") or "").strip()
    base_url = str(body_dict.get("baseURL") or "").strip()
    raw_custom = body_dict.get("customHeaders") or {}

    if prov == "anthropic":
        norm_base = normalize_anthropic_base_url(base_url or ANTHROPIC_DEFAULT_BASE_URL)
        if not re.match(r"^https?://", norm_base, re.I):
            return 400, {"error": {"message": "Invalid Anthropic base URL."}}
        hdrs = parse_custom_headers(raw_custom, norm_base)
        if not api_key and not hdrs:
            return 400, {"error": {"message": "Provide an Anthropic API key or gateway header to fetch live models."}}
        lower_keys = {k.lower() for k in hdrs}
        headers = {"Accept": "application/json", **hdrs}
        if "anthropic-version" not in lower_keys:
            headers["anthropic-version"] = ANTHROPIC_VERSION
        if api_key and "x-api-key" not in lower_keys:
            headers["x-api-key"] = api_key
        target_url = norm_base + "/v1/models?limit=100"
    elif prov == "nvidia":
        chat_url = normalize_nvidia_chat_url(base_url or NVIDIA_DEFAULT_URL)
        if not re.match(r"^https?://", chat_url, re.I):
            return 400, {"error": {"message": "Invalid NVIDIA base URL."}}
        target_url = re.sub(r"/chat/completions$", "/models", chat_url, flags=re.I)
        headers = {"Accept": "application/json"}
        if api_key:
            headers["Authorization"] = "Bearer " + api_key
    elif prov == "openrouter":
        chat_url = normalize_openai_chat_url(base_url or "https://openrouter.ai/api/v1/chat/completions")
        if not re.match(r"^https?://", chat_url, re.I):
            return 400, {"error": {"message": "Invalid OpenRouter base URL."}}
        target_url = re.sub(r"/chat/completions$", "/models", chat_url, flags=re.I)
        hdrs = parse_custom_headers(raw_custom, target_url)
        lower_keys = {k.lower() for k in hdrs}
        headers = {"Accept": "application/json"}
        if api_key and "authorization" not in lower_keys:
            headers["Authorization"] = "Bearer " + api_key
        headers.update(hdrs)
    elif prov == "ollama":
        target_url = "https://ollama.com/v1/models"
        headers = {"Accept": "application/json"}
        if api_key:
            headers["Authorization"] = "Bearer " + api_key
    else:
        return 400, {"error": {"message": "Unsupported provider."}}

    try:
        req = urllib.request.Request(target_url, headers=headers, method="GET")
        with urllib.request.urlopen(req, timeout=15) as resp:
            parsed = json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        err_txt = e.read().decode(errors="replace")
        try:
            err_json = json.loads(err_txt)
            msg = (err_json.get("error") or {}).get("message") or err_json.get("message") or err_txt[:300]
        except Exception:
            msg = err_txt[:300] or f"HTTP {e.code}"
        return e.code, {"error": {"message": msg}}
    except Exception as e:
        return 502, {"error": {"message": str(e)}}

    raw_list = parsed.get("data") if isinstance(parsed.get("data"), list) else (
        parsed.get("models") if isinstance(parsed.get("models"), list) else []
    )
    seen = set()
    models = []
    for m in raw_list:
        if not isinstance(m, dict):
            continue
        mid = str(m.get("id") or m.get("model") or m.get("name") or "").strip()
        if not mid or mid in seen:
            continue
        seen.add(mid)
        mname = str(m.get("display_name") or (m.get("name") if m.get("name") and m.get("name") != mid else "") or "").strip()
        pricing = m.get("pricing") if isinstance(m.get("pricing"), dict) else None
        is_free = bool(re.search(r":free$", mid, re.I)) or (
            pricing is not None and str(pricing.get("prompt")) == "0" and str(pricing.get("completion")) == "0"
        )
        models.append({"id": mid, "name": mname, "free": is_free})
    return 200, {"provider": prov, "url": target_url, "models": models}


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Set CSP via HTTP header — Safari's <meta> CSP handling for
        # connect-src can be unreliable; the header is authoritative.
        self.send_header("Content-Security-Policy",
            "default-src 'none'; script-src 'unsafe-inline' 'self'; "
            "style-src 'unsafe-inline'; img-src data:; manifest-src 'self'; "
            "worker-src 'self'; connect-src 'self' https: http://127.0.0.1:* http://localhost:*")
        super().end_headers()

    def do_POST(self):
        if self.path == "/transcribe":
            length = int(self.headers.get("Content-Length", 0))
            mime = self.headers.get("Content-Type", "")
            body = self.rfile.read(length)
            try:
                result = transcribe(body, mime)
            except Exception as e:
                result = {"error": "server: " + str(e)}
            payload = json.dumps(result).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        elif self.path in ("/api/anthropic", "/api/openai", "/api/models"):
            length = int(self.headers.get("Content-Length", 0))
            raw = self.rfile.read(length)
            try:
                body_dict = json.loads(raw.decode() or "{}")
                if self.path == "/api/anthropic":
                    status, result = proxy_anthropic_request(body_dict)
                elif self.path == "/api/models":
                    status, result = proxy_models_request(body_dict)
                else:
                    status, result = proxy_openai_request(body_dict)
            except Exception as e:
                status, result = 400, {"error": {"message": str(e)}}
            payload = json.dumps(result).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Expose-Headers", "X-Rounding-Proxy")
            self.send_header("X-Rounding-Proxy", "1")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        elif self.path == "/learn":
            # Receives learned corrections, vocabulary, and transcript fixes
            # from the browser and merges them into the server-side store.
            length = int(self.headers.get("Content-Length", 0))
            raw = self.rfile.read(length)
            try:
                client_data = json.loads(raw.decode())
                learned = load_learned()

                # Merge corrections
                for c in client_data.get("corrections", []):
                    existing = next(
                        (x for x in learned["corrections"]
                         if x.get("field") == c.get("field")
                         and x.get("raw", "").lower() == c.get("raw", "").lower()),
                        None
                    )
                    if existing:
                        existing["corrected"] = c.get("corrected", existing["corrected"])
                        existing["count"] = max(existing.get("count", 1), c.get("count", 1))
                    else:
                        learned["corrections"].append(c)

                # Merge transcript fixes
                for f in client_data.get("transcript_fixes", []):
                    existing = next(
                        (x for x in learned.get("transcript_fixes", [])
                         if x.get("raw", "").lower() == f.get("raw", "").lower()),
                        None
                    )
                    if existing:
                        existing["corrected"] = f.get("corrected", existing["corrected"])
                        existing["count"] = max(existing.get("count", 1), f.get("count", 1))
                    else:
                        learned.setdefault("transcript_fixes", []).append(f)

                # Merge vocabulary (union, keep top 300)
                client_vocab = client_data.get("vocab", [])
                if isinstance(client_vocab, dict):
                    # Convert {term: count} dict to list of terms
                    client_vocab = sorted(client_vocab.keys(),
                                          key=lambda k: client_vocab[k], reverse=True)
                existing_set = set(learned.get("vocab", []))
                for term in client_vocab:
                    if term not in existing_set:
                        learned.setdefault("vocab", []).append(term)
                        existing_set.add(term)
                if len(learned.get("vocab", [])) > 300:
                    learned["vocab"] = learned["vocab"][:300]

                # Cap corrections at 300
                if len(learned["corrections"]) > 300:
                    learned["corrections"] = sorted(
                        learned["corrections"],
                        key=lambda c: c.get("count", 1), reverse=True
                    )[:300]

                save_learned(learned)
                n_corr = len(learned["corrections"])
                n_vocab = len(learned.get("vocab", []))
                n_fixes = len(learned.get("transcript_fixes", []))
                print(f"[Learn] Synced from client: {n_corr} corrections, {n_vocab} vocab, {n_fixes} transcript fixes")
                result = {"ok": True, "corrections": n_corr, "vocab": n_vocab, "fixes": n_fixes}
            except Exception as e:
                result = {"error": "learn: " + str(e)}

            payload = json.dumps(result).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)

        else:
            self.send_response(404)
            self.end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


def main():
    # --- auto-generate self-signed cert if missing (same as serve-https.py) ----
    if not os.path.exists(CERT) or not os.path.exists(KEY):
        print("Generating self-signed certificate (one-time)…")
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048",
             "-keyout", KEY, "-out", CERT, "-sha256", "-days", "3650", "-nodes",
             "-subj", "/CN=Rounding-List-Local"],
            check=True, capture_output=True,
        )
        print("Certificate generated.\n")

    # --- detect Mac LAN IP ----------------------------------------------------
    ip = None
    try:
        for iface in ("en0", "en1", "en2"):
            r = subprocess.run(["ipconfig", "getifaddr", iface],
                               capture_output=True, text=True)
            if r.stdout.strip():
                ip = r.stdout.strip()
                break
    except Exception:
        pass  # non-macOS or ipconfig missing — user can still read the IP manually

    os.chdir(DIR)
    httpd = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(CERT, KEY)
    httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)

    # Plain-HTTP copy for THIS Mac's browser. Browsers treat 127.0.0.1 as a
    # secure context, so the mic works here with NO certificate click-through.
    # Bound to 127.0.0.1 only — not reachable from other devices. The iPad
    # keeps using the HTTPS server on PORT above.
    http_port = 8808
    try:
        httpd_plain = http.server.ThreadingHTTPServer(("127.0.0.1", http_port), Handler)
        threading.Thread(target=httpd_plain.serve_forever, daemon=True).start()
    except OSError as e:
        print(f"NOTE: http://127.0.0.1:{http_port} unavailable ({e}) — using https only.")

    bar = "=" * 56
    print(bar)
    print("  Rounding List — AI dictation bridge + HTTPS server")
    print(bar)
    if ip:
        print(f"\n  On this Mac (Chrome/Safari, no cert warning):")
        print(f"    http://127.0.0.1:{http_port}/rounding-list.html")
        print(f"\n  On iPad:")
        print(f"    https://{ip}:{PORT}/rounding-list.html\n")
    else:
        print(f"\n  Could not auto-detect your Mac's LAN IP.")
        print(f"  On this Mac:  http://127.0.0.1:{http_port}/rounding-list.html")
        print(f"  On iPad:      https://<YOUR-MAC-IP>:{PORT}/rounding-list.html")
        print(f"  (Find the Mac's IP in System Settings → Network)\n")

    provs = get_configured_providers()
    issues = []
    if not provs:
        issues.append("• Neither .anthropic_key, .nvidia_key, .openrouter_key, nor .ollama_key has a key — paste at least one API key.")
    if not shutil.which("ffmpeg"):
        issues.append("• ffmpeg not found — run setup-ai.command.")
    if not os.path.exists(CFG["whisper_model"]):
        issues.append(f"• Whisper model not found at {CFG['whisper_model']} — run setup-ai.command.")
    if not os.path.exists(CFG["whisper_bin"]):
        issues.append(f"• whisper binary not found at {CFG['whisper_bin']} — run setup-ai.command.")
    if issues:
        print("  Status (fix these to enable dictation):")
        for i in issues:
            print("  " + i)
    else:
        names = " + ".join(f"{p['label']} ({p['model']})" for p in provs)
        print(f"  Whisper + {names} ready. Dictation enabled.")
    print("\n  Press Ctrl+C to stop.\n" + bar + "\n")

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")


if __name__ == "__main__":
    main()