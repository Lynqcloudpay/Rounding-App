#!/bin/bash
# Double-click this file on your Mac to start the Rounding List local server.
cd "$(dirname "$0")" || exit 1
PORT=8000

echo "============================================"
echo "  Rounding List — local server"
echo "============================================"
echo ""
echo "On your iPad (same Wi-Fi as this Mac), open Safari and go to:"
echo ""

IP=""
for iface in en0 en1 en2; do
  addr=$(ipconfig getifaddr "$iface" 2>/dev/null)
  if [ -n "$addr" ]; then IP="$addr"; break; fi
done

if [ -z "$IP" ]; then
  echo "  (Could not auto-detect your Mac's IP.)"
  echo "  Find it: System Settings -> Network -> Wi-Fi -> Details -> IP address"
  echo "  Then open:  http://<YOUR-MAC-IP>:$PORT/rounding-list.html"
else
  echo "  http://$IP:$PORT/rounding-list.html"
fi

echo ""
echo "Then in iPad Safari: tap the Share icon -> Add to Home Screen."
echo ""
echo "After it installs, you can stop this server (press Ctrl+C in this window)."
echo "The app will keep working offline on the iPad."
echo ""
echo "Keep this window open until the install is done."
echo "============================================"
echo ""

python3 -m http.server "$PORT" --bind 0.0.0.0