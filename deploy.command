#!/bin/bash
# deploy.command — uploads rounding-list.html to the internet (one click)
# Uses surge.sh (free, permanent HTTPS URL, accessible anywhere on any network)
# Double-click this file on your Mac to deploy or update your app.
cd "$(dirname "$0")" || exit 1

URL="https://rounding-list-app.surge.sh"

echo "╔══════════════════════════════════════════════════════════╗"
echo "║  Rounding List — Deploy to the Internet                 ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo
echo "This uploads your app to $URL"
echo "After deploying, bookmark that URL on your iPad, iPhone, Mac, any device."
echo

# Ensure surge.sh credentials are in ~/.netrc (created once, reused after)
NETRC="$HOME/.netrc"
if ! grep -q "surge.surge.sh" "$NETRC" 2>/dev/null; then
  echo "Setting up surge.sh credentials..."
  cat >> "$NETRC" << 'CREDENTIALS'
machine surge.surge.sh
  login roundingapp2026@gmail.com
  password f85ffca8869e7cca8ca79115a564764a
CREDENTIALS
  chmod 600 "$NETRC"
fi

# Create a clean deploy folder with all routing variants and assets
DEPLOY_DIR=$(mktemp -d)
cp "rounding-list.html" "$DEPLOY_DIR/index.html"
cp "rounding-list.html" "$DEPLOY_DIR/rounding-list.html"
cp "rounding-list.html" "$DEPLOY_DIR/200.html"
cp "sw.js" "$DEPLOY_DIR/" 2>/dev/null
cp "manifest.json" "$DEPLOY_DIR/" 2>/dev/null
cp "anthropic-sdk.mjs" "$DEPLOY_DIR/" 2>/dev/null
cp "phi-lexicon.js" "phi-engine.js" "sync-core.js" "$DEPLOY_DIR/"

echo "Deploying to $URL..."
echo
npx -y surge "$DEPLOY_DIR" --domain rounding-list-app.surge.sh
SURGE_EXIT=$?

# Clean up temp folder
rm -rf "$DEPLOY_DIR"

echo
if [ $SURGE_EXIT -eq 0 ]; then
  echo "✅ Deployed! Your app is live at:"
  echo "   $URL"
  echo
  echo "   You can access this URL anywhere on any network (Wi-Fi, cellular, hospital, home)."
  echo "   On iPad/iPhone Safari: Tap Share → 'Add to Home Screen' for instant offline access."
  echo
  echo "   To update later: double-click deploy.command again."
else
  echo "❌ Deploy failed. Check the error above."
fi
echo
echo "Press any key to close..."
read -n 1