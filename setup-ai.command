#!/bin/bash
# One-time setup for AI dictation in the Rounding List app.
# Installs whisper.cpp + ffmpeg, downloads a Whisper model, and creates a
# .ollama_key file for you to paste your Ollama Cloud API key into.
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
  "ollama_url": "https://api.ollama.com/v1/chat/completions",
  "model": "glm-5.3-flash:cloud",
  "whisper_bin": "$WHISPER_BIN",
  "whisper_model": "$MODEL"
}
EOF
echo "→ Wrote .ai-config.json  (edit later to switch model/paths)"

# --- Ollama Cloud key -----------------------------------------------------
if [ ! -f .ollama_key ]; then
  printf "" > .ollama_key
  chmod 600 .ollama_key
  echo "→ Created .ollama_key (empty, chmod 600)."
fi

if [ ! -s .ollama_key ]; then
  cat <<KEYMSG

════════════════════════════════════════════════════════════
  ONE LAST STEP — paste your Ollama Cloud API key
════════════════════════════════════════════════════════════
  1) Sign in at https://ollama.com  (or open the Ollama desktop app)
     → Settings → API Keys → New API key
  2) Open  Rounding App/.ollama_key  in TextEdit
     (Finder → Rounding App → right-click .ollama_key → Open With → TextEdit)
  3) Paste the key and save. Nothing else in the file.
════════════════════════════════════════════════════════════

KEYMSG
else
  echo "→ .ollama_key already has content. Good."
fi

echo "✅ Setup complete."
echo "   Your app is accessible anywhere on any device at:"
echo "   👉 https://rounding-list-app.surge.sh"
echo
echo "   (For local offline development on your Mac, you can also run start-ai.command)"
echo