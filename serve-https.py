#!/usr/bin/env python3
"""
Self-signed HTTPS server for the Rounding List app.
Auto-generates a certificate if none exists, then serves the
current directory over HTTPS so iPad Safari can register the
service worker and install the app offline.
"""
import http.server
import ssl
import os
import subprocess
import sys

PORT = 8443
DIR = os.path.dirname(os.path.abspath(__file__))
CERT = os.path.join(DIR, "cert.pem")
KEY  = os.path.join(DIR, "key.pem")

# --- MIME type for .pem so iOS offers to install the profile -----------
import mimetypes
mimetypes.add_type("application/x-x509-ca-cert", ".pem")
mimetypes.add_type("application/javascript", ".mjs")

# --- Auto-generate self-signed cert if missing -------------------------
if not os.path.exists(CERT) or not os.path.exists(KEY):
    print("Generating self-signed certificate (one-time)…")
    try:
        subprocess.run(
            [
                "openssl", "req", "-x509", "-newkey", "rsa:2048",
                "-keyout", KEY, "-out", CERT, "-sha256",
                "-days", "3650", "-nodes",
                "-subj", "/CN=Rounding-List-Local",
            ],
            check=True,
            capture_output=True,
        )
    except subprocess.CalledProcessError as e:
        print("ERROR generating certificate:")
        print(e.stderr.decode())
        sys.exit(1)
    print("Certificate generated.\n")

# --- Detect Mac LAN IP -------------------------------------------------
IP = None
for iface in ("en0", "en1", "en2"):
    try:
        r = subprocess.run(
            ["ipconfig", "getifaddr", iface],
            capture_output=True, text=True,
        )
        if r.stdout.strip():
            IP = r.stdout.strip()
            break
    except Exception:
        pass

os.chdir(DIR)

# --- Start HTTPS server ------------------------------------------------
httpd = http.server.HTTPServer(("0.0.0.0", PORT),
                               http.server.SimpleHTTPRequestHandler)

ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain(CERT, KEY)
httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)

bar = "=" * 56
print(bar)
print("  Rounding List — HTTPS server (for iPad offline install)")
print(bar)
print()

if IP:
    # STEP 1 — trust the cert
    print("STEP 1 — Trust the certificate on your iPad (ONE-TIME):")
    print()
    print("  a) In iPad Safari, open:")
    print(f"       https://{IP}:{PORT}/cert.pem")
    print("  b) Safari warns 'not trusted' → tap Continue / Visit Website")
    print("  c) Settings app → 'Profile Downloaded' near the top → Install")
    print("     → enter iPad passcode → Install → Install → Install")
    print("  d) Settings → General → About → Certificate Trust Settings")
    print("     → turn ON the toggle for 'Rounding-List-Local'")
    print()
    # STEP 2 — open the app
    print("STEP 2 — Open the app:")
    print(f"       https://{IP}:{PORT}/rounding-list.html")
    print()
    # STEP 3 — add to home screen
    print("STEP 3 — Install on Home Screen:")
    print("  a) Tap the Share icon (box with up-arrow)")
    print("  b) Add to Home Screen → Add")
    print()
    print("DONE. Tap the Rounding icon to open it full-screen, offline.")
else:
    print("  Could not auto-detect your Mac's IP.")
    print(f"  Find it in System Settings → Network, then open:")
    print(f"  https://<YOUR-IP>:{PORT}/rounding-list.html")
    print()
    print("  Download the cert first: https://<YOUR-IP>:{PORT}/cert.pem")

print()
print("Keep this window open during install.  Press Ctrl+C to stop.")
print(bar)
print()

try:
    httpd.serve_forever()
except KeyboardInterrupt:
    print("\nServer stopped.")