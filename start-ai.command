#!/bin/bash
# Double-click to start the Rounding List AI dictation bridge + HTTPS server.
# (Run setup-ai.command once first to install Whisper + set your Ollama key.)
cd "$(dirname "$0")" || exit 1

# Auto-open the app in your browser once the server is up. The mic ONLY
# works when the page is served by this bridge — never double-click
# rounding-list.html itself (that opens file://, which can't dictate).
(
  for i in $(seq 1 40); do
    if curl -s --max-time 1 http://127.0.0.1:8808/ -o /dev/null 2>/dev/null; then
      open "http://127.0.0.1:8808/rounding-list.html"
      exit 0
    fi
    sleep 0.25
  done
) &

python3 "serve-ai.py"