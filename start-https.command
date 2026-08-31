#!/bin/bash
# Double-click this file on your Mac to start the Rounding List HTTPS server.
# This gives your iPad a real HTTPS origin so the service worker registers
# and the app works fully offline after Add to Home Screen.
cd "$(dirname "$0")" || exit 1
python3 "$(dirname "$0")/serve-https.py"