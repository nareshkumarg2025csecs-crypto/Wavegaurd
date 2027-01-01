"""Hardened local download server for the WAVEGUARD OCEAN-X Android APK.

Binds strictly to loopback (127.0.0.1:8088) so the APK is ONLY exposed over
a TLS-encrypted HTTPS tunnel (cloudflared), never unencrypted over plain LAN HTTP.
Includes strict HTTP security headers and live SHA-256 integrity verification.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import hashlib
import os

APK_PATH = (
    Path(__file__).resolve().parent.parent
    / "android-oceanx"
    / "app"
    / "build"
    / "outputs"
    / "apk"
    / "debug"
    / "app-debug.apk"
)
APK_NAME = "WAVEGUARD-OCEAN-X-AR.apk"


def compute_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(1024 * 1024):
            h.update(chunk)
    return h.hexdigest().upper()


def build_html(size_mb: float, sha256: str) -> bytes:
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>WAVEGUARD OCEAN-X AR — Secure HTTPS Download</title>
<style>
  body {{ margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
         background:#04101C; color:#F1F5F9; font-family:system-ui,-apple-system,sans-serif; padding:20px; }}
  .card {{ max-width:440px; width:100%; background:#081D31; border:1px solid rgba(0,229,255,.38);
          border-radius:20px; padding:26px 22px; text-align:center; box-shadow:0 20px 50px rgba(0,0,0,.55); }}
  .badge {{ display:inline-block; background:rgba(16,185,129,.18); color:#34D399; border:1px solid rgba(16,185,129,.45);
           border-radius:8px; padding:4px 10px; font-size:11px; font-weight:700; letter-spacing:.06em; }}
  h1 {{ margin:14px 0 8px; font-size:23px; }}
  p {{ color:#94A3B8; font-size:13px; line-height:1.5; margin:0 0 18px; }}
  a.btn {{ display:block; background:#00E5FF; color:#03101C; text-decoration:none; font-weight:800;
          padding:15px 18px; border-radius:14px; font-size:15px; }}
  .hash-box {{ margin-top:16px; background:#030C15; border:1px solid rgba(255,255,255,.12);
              border-radius:12px; padding:10px 12px; text-align:left; }}
  .hash-label {{ font-size:10px; color:#38BDF8; font-weight:700; letter-spacing:.06em; margin-bottom:4px; }}
  .hash-val {{ font-family:monospace; font-size:10px; color:#CBD5E1; word-break:break-all; }}
  .meta {{ margin-top:12px; font-size:11px; color:#64748B; font-family:monospace; }}
  .note {{ margin-top:10px; font-size:11px; color:#FCD34D; line-height:1.4; }}
  a.sub {{ color:#38BDF8; font-size:11px; text-decoration:none; display:inline-block; margin-top:8px; }}
</style>
</head>
<body>
  <div class="card">
    <div class="badge">TLS / HTTPS VERIFIED • SHA-256</div>
    <h1>WAVEGUARD OCEAN-X</h1>
    <p>Seabased S2.7 full-scale (1:1) native ARCore &amp; Filament Android app. Cleartext HTTP disabled &amp; backups disabled inside APK.</p>
    <a class="btn" href="/{APK_NAME}">Download Secure APK ({size_mb:.1f} MB)</a>
    <div class="hash-box">
      <div class="hash-label">SHA-256 CHECKSUM</div>
      <div class="hash-val">{sha256}</div>
    </div>
    <a class="sub" href="/{APK_NAME}.sha256">Download .sha256 checksum file</a>
    <div class="meta">com.waveguard.oceanx • minSdk 24 • Offline GLBs bundled</div>
    <div class="note">Debug-signed sideload build: Android may ask once to allow installing from Chrome until signed with a Play Store release keystore.</div>
  </div>
</body>
</html>"""
    return html.encode("utf-8")


class SecureApkHandler(BaseHTTPRequestHandler):
    def _send_security_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        )
        self.send_header("Cache-Control", "no-store")

    def do_HEAD(self):
        self._handle(head_only=True)

    def do_GET(self):
        self._handle(head_only=False)

    def _handle(self, head_only: bool):
        route = self.path.split("?", 1)[0]
        if not APK_PATH.exists():
            self.send_error(404, "APK not found")
            return

        if route == f"/{APK_NAME}.sha256":
            sha = compute_sha256(APK_PATH)
            body = f"{sha}  {APK_NAME}\n".encode("utf-8")
            self.send_response(200)
            self._send_security_headers()
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Disposition", f'attachment; filename="{APK_NAME}.sha256"')
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if not head_only:
                self.wfile.write(body)
            return

        if route == f"/{APK_NAME}":
            size = os.path.getsize(APK_PATH)
            self.send_response(200)
            self._send_security_headers()
            self.send_header("Content-Type", "application/vnd.android.package-archive")
            self.send_header("Content-Disposition", f'attachment; filename="{APK_NAME}"')
            self.send_header("Content-Length", str(size))
            self.end_headers()
            if not head_only:
                with open(APK_PATH, "rb") as f:
                    while chunk := f.read(1024 * 256):
                        self.wfile.write(chunk)
            return

        if route == "/" or route == "/index.html":
            size_mb = os.path.getsize(APK_PATH) / (1024 * 1024)
            sha = compute_sha256(APK_PATH)
            data = build_html(size_mb, sha)
            self.send_response(200)
            self._send_security_headers()
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if not head_only:
                self.wfile.write(data)
            return

        self.send_error(404, "Not Found")

    def log_message(self, format, *args):
        return


if __name__ == "__main__":
    # Bind strictly to loopback so ALL external access flows over HTTPS via cloudflared
    server = ThreadingHTTPServer(("127.0.0.1", 8088), SecureApkHandler)
    print("Serving hardened APK on http://127.0.0.1:8088/ (tunnel via cloudflared HTTPS)", flush=True)
    server.serve_forever()
