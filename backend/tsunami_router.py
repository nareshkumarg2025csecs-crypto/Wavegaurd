"""FastAPI router for Lab-Engineer-Only OTP Verification guarding Tsunami Simulation."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1/tsunami", tags=["Tsunami Simulation OTP"])

OTP_TTL_MINUTES = 10


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def _is_expired(expires_at_iso: str) -> bool:
    try:
        dt = datetime.fromisoformat(expires_at_iso.replace("Z", "+00:00"))
        return _utc_now() >= dt
    except Exception:
        return True


def _require_mysql(request: Request):
    db = request.app.state.location_db
    if not hasattr(db, "create_tsunami_otp"):
        raise HTTPException(
            status_code=501,
            detail="Tsunami simulation OTP requires MySQL backend (DB_ENGINE=mysql).",
        )
    return db


class RequestTsunamiOtpBody(BaseModel):
    engineer_id: str = Field(..., min_length=2, max_length=64)


class VerifyTsunamiOtpBody(BaseModel):
    engineer_id: str = Field(..., min_length=2, max_length=64)
    otp_code: str = Field(..., min_length=6, max_length=6)


@router.post("/request-otp")
async def request_tsunami_otp(payload: RequestTsunamiOtpBody, db=Depends(_require_mysql)) -> dict:
    approver = db.find_authorized_approver(payload.engineer_id)
    if not approver:
        raise HTTPException(
            status_code=403,
            detail=(
                f"ID '{payload.engineer_id}' is NOT an authorized Lab Engineer account in MySQL. "
                "Tsunami simulation OTP denied."
            ),
        )

    now = _utc_now()
    exp = now + timedelta(minutes=OTP_TTL_MINUTES)
    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    row = db.create_tsunami_otp(
        engineer_id=approver["id"],
        engineer_name=approver["name"],
        otp_code=otp_code,
        created_at=_iso(now),
        expires_at=_iso(exp),
    )
    return {
        "ok": True,
        "engineer_id": approver["id"],
        "engineer_name": approver["name"],
        "engineer_role": approver["role"],
        "otp_code": row["otp_code"],
        "expires_at": row["expires_at"],
        "note": (
            "Single-use 6-digit OTP issued for authorized Lab Engineer account. "
            "(No SMS gateway configured — shown directly for authorized lab session.)"
        ),
    }


@router.post("/verify-otp")
async def verify_tsunami_otp(payload: VerifyTsunamiOtpBody, db=Depends(_require_mysql)) -> dict:
    code = payload.otp_code.strip()
    if not code.isdigit() or len(code) != 6:
        raise HTTPException(status_code=400, detail="Enter a valid 6-digit numeric OTP.")

    approver = db.find_authorized_approver(payload.engineer_id)
    if not approver:
        raise HTTPException(
            status_code=403,
            detail="Unauthorized Lab Engineer ID. Tsunami simulation locked.",
        )

    otp_row = db.get_active_tsunami_otp(approver["id"], code)
    if not otp_row:
        raise HTTPException(
            status_code=403,
            detail="Invalid or already-used 6-digit OTP for this Lab Engineer ID.",
        )
    if _is_expired(otp_row["expires_at"]):
        db.consume_tsunami_otp(otp_row["id"])
        raise HTTPException(
            status_code=403,
            detail="OTP expired. Request a new 6-digit OTP for this Lab Engineer ID.",
        )

    db.consume_tsunami_otp(otp_row["id"])
    audit = db.log_tsunami_authorization(
        engineer_id=approver["id"],
        engineer_name=approver["name"],
        engineer_role=approver["role"],
        otp_code_used=code,
        scenario="TSUNAMI",
    )
    return {
        "ok": True,
        "authorized": True,
        "authorization_token": secrets.token_hex(16),
        "engineer_id": approver["id"],
        "engineer_name": approver["name"],
        "engineer_role": approver["role"],
        "authorized_at": audit["authorized_at"],
    }


@router.get("/audit")
async def get_tsunami_audit(
    limit: int = Query(default=20, ge=1, le=100),
    db=Depends(_require_mysql),
) -> dict:
    return {"ok": True, "logs": db.list_tsunami_audit(limit=limit)}
