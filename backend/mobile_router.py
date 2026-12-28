"""FastAPI router for OTP-Gated Mobile PWA App Download & Remote Account-Delete Auto-Wipe."""
from __future__ import annotations

import secrets
import socket
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Path, Query, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1/mobile", tags=["Mobile App & OTP"])

OTP_TTL_MINUTES = 10


def _detect_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "localhost"


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def _generate_6_digit_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _require_mysql(request: Request):
    db = request.app.state.location_db
    if not hasattr(db, "create_mobile_otp"):
        raise HTTPException(
            status_code=501,
            detail="Mobile OTP download requires MySQL backend (DB_ENGINE=mysql).",
        )
    return db


def _is_expired(expires_at_iso: str) -> bool:
    try:
        dt = datetime.fromisoformat(expires_at_iso.replace("Z", "+00:00"))
        return _utc_now() >= dt
    except Exception:
        return True


def _ensure_fresh_otp(db, account_id: str, account_name: str, force_new: bool = False) -> dict:
    if not force_new:
        existing = db.get_active_mobile_otp(account_id)
        if existing and not _is_expired(existing["expires_at"]):
            return existing
    now = _utc_now()
    exp = now + timedelta(minutes=OTP_TTL_MINUTES)
    return db.create_mobile_otp(
        account_id=account_id,
        account_name=account_name,
        otp_code=_generate_6_digit_otp(),
        created_at=_iso(now),
        expires_at=_iso(exp),
    )


class RefreshOtpRequest(BaseModel):
    account_id: str = Field(..., min_length=1, max_length=64)
    account_name: str = Field(default="Lab Engineer", max_length=120)


class VerifyOtpRequest(BaseModel):
    otp_code: str = Field(..., min_length=6, max_length=6)


@router.get("/info")
async def get_mobile_info(
    account_id: str = Query(..., min_length=1, max_length=64),
    account_name: str = Query(default="Lab Engineer", max_length=120),
    db=Depends(_require_mysql),
) -> dict:
    otp_row = _ensure_fresh_otp(db, account_id, account_name, force_new=False)
    lan_ip = _detect_lan_ip()
    active_installs = db.count_active_mobile_installs(account_id)
    return {
        "ok": True,
        "lan_ip": lan_ip,
        "download_url": f"http://{lan_ip}:5173/mobile-download",
        "otp_code": otp_row["otp_code"],
        "created_at": otp_row["created_at"],
        "expires_at": otp_row["expires_at"],
        "active_installs": active_installs,
    }


@router.post("/otp/refresh")
async def refresh_mobile_otp(payload: RefreshOtpRequest, db=Depends(_require_mysql)) -> dict:
    otp_row = _ensure_fresh_otp(db, payload.account_id, payload.account_name, force_new=True)
    lan_ip = _detect_lan_ip()
    return {
        "ok": True,
        "lan_ip": lan_ip,
        "download_url": f"http://{lan_ip}:5173/mobile-download",
        "otp_code": otp_row["otp_code"],
        "created_at": otp_row["created_at"],
        "expires_at": otp_row["expires_at"],
    }


@router.post("/verify-otp")
async def verify_mobile_otp(
    payload: VerifyOtpRequest,
    user_agent: Optional[str] = Header(default=""),
    db=Depends(_require_mysql),
) -> dict:
    code = payload.otp_code.strip()
    if not code.isdigit() or len(code) != 6:
        raise HTTPException(status_code=400, detail="Enter a valid 6-digit numeric OTP code.")

    row = db.find_active_otp_by_code(code)
    if not row:
        raise HTTPException(
            status_code=403,
            detail="Invalid or already-used 6-digit OTP. Check the code on your WAVEGUARD desktop.",
        )
    if _is_expired(row["expires_at"]):
        db.consume_mobile_otp(row["id"])
        raise HTTPException(
            status_code=403,
            detail="This 6-digit OTP has expired. Click Refresh OTP on your desktop and try again.",
        )

    # Single-use OTP: consume immediately and issue a persistent install token bound to this account
    db.consume_mobile_otp(row["id"])
    install_token = secrets.token_hex(24)
    install = db.create_mobile_install(
        install_token=install_token,
        account_id=row["account_id"],
        account_name=row["account_name"],
        user_agent=user_agent or "Mobile Browser",
    )
    lan_ip = _detect_lan_ip()
    return {
        "ok": True,
        "install_token": install["install_token"],
        "account_id": install["account_id"],
        "account_name": install["account_name"],
        "installed_at": install["installed_at"],
        "app_url": f"http://{lan_ip}:5173/?wg_install={install['install_token']}",
        "bundle_url": f"/api/v1/mobile/download-bundle?install_token={install['install_token']}",
    }


@router.get("/session-status")
async def check_mobile_session(
    install_token: str = Query(..., min_length=16, max_length=64),
    db=Depends(_require_mysql),
) -> dict:
    row = db.get_mobile_install(install_token)
    if not row or row.get("status") != "ACTIVE":
        return {
            "ok": True,
            "active": False,
            "wiped": True,
            "reason": "Account was deleted or mobile access was revoked. All local app data must be wiped.",
        }
    return {
        "ok": True,
        "active": True,
        "wiped": False,
        "account_id": row["account_id"],
        "account_name": row["account_name"],
        "installed_at": row["installed_at"],
    }


@router.delete("/account/{account_id}")
async def delete_account_and_wipe_mobile(
    account_id: str = Path(..., min_length=1, max_length=64),
    db=Depends(_require_mysql),
) -> dict:
    counts = db.revoke_account_and_mobile(account_id, delete_user_row=True)
    return {
        "ok": True,
        "account_id": account_id,
        "wiped": True,
        **counts,
        "note": (
            "Account deleted/revoked in MySQL and all linked mobile app sessions invalidated. "
            "Installed PWAs automatically wipe local storage, caches, and service worker on their next check."
        ),
    }


@router.get("/download-bundle", response_class=HTMLResponse)
async def download_mobile_bundle(
    install_token: str = Query(..., min_length=16, max_length=64),
    db=Depends(_require_mysql),
):
    row = db.get_mobile_install(install_token)
    if not row or row.get("status") != "ACTIVE":
        raise HTTPException(status_code=403, detail="Invalid or revoked mobile install token.")

    lan_ip = _detect_lan_ip()
    target = f"http://{lan_ip}:5173/?wg_install={install_token}"
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
<meta name="theme-color" content="#030A14" />
<title>WAVEGUARD Mobile Launcher</title>
<style>
  body {{ margin:0; font-family:system-ui,sans-serif; background:#030A14; color:#e2e8f0; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; text-align:center; }}
  .card {{ max-width:380px; border:1px solid #00e5ff66; border-radius:18px; padding:24px; background:#061224; }}
  h1 {{ margin:0 0 8px; color:#00e5ff; font-size:20px; }}
  a {{ display:block; margin-top:16px; background:#00e5ff; color:#02101e; padding:12px 16px; border-radius:12px; font-weight:800; text-decoration:none; }}
  p {{ font-size:13px; color:#94a3b8; line-height:1.5; }}
</style>
</head>
<body>
  <div class="card">
    <h1>WAVEGUARD Mobile App</h1>
    <p>Authorized for <strong>{row['account_name']}</strong><br/>ID: <code>{row['account_id']}</code></p>
    <p>Opening the full mobile PWA dashboard with live extreme-wave alarms &amp; emergency lab reports…</p>
    <a href="{target}">Launch WAVEGUARD Mobile</a>
    <p style="font-size:11px;margin-top:14px">Note: If this account is deleted on desktop, this launcher &amp; app data wipe automatically.</p>
  </div>
  <script>
    setTimeout(function(){{ window.location.href = {target!r}; }}, 900);
  </script>
</body>
</html>"""
    return HTMLResponse(
        content=html,
        headers={"Content-Disposition": 'attachment; filename="WAVEGUARD-Mobile.html"'},
    )
