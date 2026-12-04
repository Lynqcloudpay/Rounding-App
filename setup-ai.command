#!/bin/bash
# One-time setup for AI dictation in the Rounding List app.
# Installs whisper.cpp + ffmpeg, downloads a Whisper model, and creates
# .anthropic_key, .nvidia_key, .openrouter_key, and .ollama_key files for your AI API key(s).
# Double-click this file on your Mac.
set -e
cd "$(dirname "$0")" || exit 1

echo "Rounding List — AI dictation setup"
echo "=================================="
echo

if [ "$(uname)" != "Darwin" ]; then
  echo "This setup script is for macOS."; exit 1
fi

# --- Homebrew -------------------------------------------------------------
if ! command -v brew >/dev/null 2>&1; then
  echo "Homebrew is required. Install it from https://brew.sh then re-run this:"
  echo '  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
  exit 1
fi

echo "→ Installing whisper-cpp and ffmpeg (skips if already installed)…"
brew install whisper-cpp ffmpeg || echo "(continuing — may already be installed)"
python3 -m pip install --user anthropic >/dev/null 2>&1 || true
echo

# --- Whisper binary path (for .ai-config.json) ----------------------------
WHISPER_BIN="$(command -v whisper-cli || command -v whisper || echo /opt/homebrew/bin/whisper-cli)"
echo "→ Whisper binary: $WHISPER_BIN"

# --- Download Whisper model (English small, ~466 MB) ---------------------
MODELS_DIR="$(pwd)/.models"
mkdir -p "$MODELS_DIR"
MODEL="$MODELS_DIR/ggml-small.en.bin"
if [ ! -f "$MODEL" ]; then
  echo "→ Downloading Whisper small.en model (~466 MB, one-time)…"
  curl -L --fail -o "$MODEL" https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin
  echo "  done."
else
  echo "→ Whisper model already present ($MODEL)"
fi
echo

# --- Config file ----------------------------------------------------------
cat > .ai-config.json <<EOF
{
  "provider": "auto",
  "anthropic_base_url": "https://api.anthropic.com",
  "anthropic_custom_headers": "",
  "anthropic_model": "claude-sonnet-4-5",
  "nvidia_url": "https://integrate.api.nvidia.com/v1/chat/completions",
  "nvidia_model": "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "openrouter_url": "https://openrouter.ai/api/v1/chat/completions",
  "openrouter_model": "google/gemini-2.5-flash",
  "ollama_url": "https://api.ollama.com/v1/chat/completions",
  "model": "glm-5.3-flash:cloud",
  "whisper_bin": "$WHISPER_BIN",
  "whisper_model": "$MODEL"
}
EOF
echo "→ Wrote .ai-config.json  (edit later to switch provider/model/paths)"

# --- API keys (Anthropic, NVIDIA NIM, OpenRouter, and/or Ollama Cloud) ----
if [ ! -f .anthropic_key ]; then
  printf "" > .anthropic_key
  chmod 600 .anthropic_key
  echo "→ Created .anthropic_key (empty, chmod 600)."
fi
if [ ! -f .nvidia_key ]; then
  printf "" > .nvidia_key
  chmod 600 .nvidia_key
  echo "→ Created .nvidia_key (empty, chmod 600)."
fi
if [ ! -f .openrouter_key ]; then
  printf "" > .openrouter_key
  chmod 600 .openrouter_key
  echo "→ Created .openrouter_key (empty, chmod 600)."
fi
if [ ! -f .ollama_key ]; then
  printf "" > .ollama_key
  chmod 600 .ollama_key
  echo "→ Created .ollama_key (empty, chmod 600)."
fi

if [ ! -s .anthropic_key ] && [ ! -s .nvidia_key ] && [ ! -s .openrouter_key ] && [ ! -s .ollama_key ]; then
  cat <<KEYMSG

════════════════════════════════════════════════════════════
  ONE LAST STEP — paste an Anthropic, NVIDIA, OpenRouter, or Ollama key
════════════════════════════════════════════════════════════
  Option A — Anthropic (Claude):
  1) Sign in at https://console.anthropic.com/settings/keys → Create Key
  2) Open  Rounding App/.anthropic_key  in TextEdit
  3) Paste the key (sk-ant-...) and save.

  Option B — NVIDIA NIM (Free Direct API):
  1) Sign in at https://build.nvidia.com → Get API Key
  2) Open  Rounding App/.nvidia_key  in TextEdit
  3) Paste the key (nvapi-...) and save.

  Option C — OpenRouter:
  1) Sign in at https://openrouter.ai/keys → Create Key
  2) Open  Rounding App/.openrouter_key  in TextEdit
  3) Paste the key (sk-or-...) and save.

  Option D — Ollama Cloud:
  1) Sign in at https://ollama.com → Settings → API Keys
  2) Open  Rounding App/.ollama_key  in TextEdit
  3) Paste the key and save.

  (You can configure multiple keys for automatic fallback.)
════════════════════════════════════════════════════════════

KEYMSG
else
  [ -s .anthropic_key ] && echo "→ .anthropic_key already has content. Good."
  [ -s .nvidia_key ] && echo "→ .nvidia_key already has content. Good."
  [ -s .openrouter_key ] && echo "→ .openrouter_key already has content. Good."
  [ -s .ollama_key ] && echo "→ .ollama_key already has content. Good."
fi

echo "✅ Setup complete."
echo "   Your app is accessible anywhere on any device at:"
echo "   👉 https://rounding-list-app.surge.sh"
echo
echo "   (For local offline development on your Mac, you can also run start-ai.command)"
echo