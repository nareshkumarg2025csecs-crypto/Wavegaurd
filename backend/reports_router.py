"""FastAPI router for MySQL-backed Digitally Signed Lab Reports (/api/v1/reports/*)."""
from __future__ import annotations

import hashlib
import hmac
import json
import os
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, status
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1/reports", tags=["Signed Reports"])


def _utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _get_signing_secret() -> bytes:
    secret = os.getenv("REPORT_SIGNING_SECRET") or os.getenv("AUTH_TOKEN_SECRET") or ""
    secret = secret.strip()
    if not secret:
        secret = "dev-ephemeral-report-signing-secret"
    return secret.encode("utf-8")


def _compute_payload_sha256(data: dict[str, Any]) -> str:
    canonical = json.dumps(data, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


def _compute_signature_hmac(report_id: str, payload_sha256: str, approver_id: str, verified_at: str) -> str:
    message = f"{report_id}|{payload_sha256}|{approver_id}|{verified_at}".encode("utf-8")
    return hmac.new(_get_signing_secret(), message, hashlib.sha256).hexdigest()


def _require_mysql(request: Request):
    db = request.app.state.location_db
    if not hasattr(db, "create_signed_report"):
        raise HTTPException(
            status_code=501,
            detail="Signed reports require MySQL database backend (DB_ENGINE=mysql).",
        )
    return db


class RegisterReportRequest(BaseModel):
    report_id: str = Field(..., min_length=6, max_length=64)
    device_id: str = Field(..., min_length=2, max_length=64)
    port_code: str = Field(..., min_length=2, max_length=16)
    port_name: str = Field(..., min_length=2, max_length=120)
    data_mode: str = Field(default="simulated", max_length=24)
    from_iso: str = Field(..., max_length=40)
    to_iso: str = Field(..., max_length=40)
    telemetry_count: int = Field(default=0, ge=0)
    notes_count: int = Field(default=0, ge=0)
    alerts_count: int = Field(default=0, ge=0)
    prepared_by_id: str = Field(..., min_length=1, max_length=64)
    prepared_by_name: str = Field(..., min_length=1, max_length=120)
    summary_snapshot: dict[str, Any] = Field(default_factory=dict)


class ApproveReportRequest(BaseModel):
    approver_id: str = Field(..., min_length=2, max_length=64)
    approval_note: Optional[str] = Field(default="", max_length=300)


class RegisterEngineerRequest(BaseModel):
    engineer_id: str = Field(..., min_length=3, max_length=64)
    name: str = Field(..., min_length=2, max_length=120)
    role: str = Field(default="Lab Engineer", max_length=64)


@router.get("/engineers")
async def list_engineers(db=Depends(_require_mysql)) -> dict:
    return {"ok": True, "engineers": db.list_lab_engineers()}


@router.post("/engineers", status_code=status.HTTP_201_CREATED)
async def add_engineer(payload: RegisterEngineerRequest, db=Depends(_require_mysql)) -> dict:
    eng = db.upsert_lab_engineer(
        engineer_id=payload.engineer_id,
        name=payload.name,
        role=payload.role,
    )
    return {"ok": True, "engineer": eng}


@router.get("")
async def list_reports(
    limit: int = Query(default=30, ge=1, le=200),
    db=Depends(_require_mysql),
) -> dict:
    return {"ok": True, "reports": db.list_signed_reports(limit=limit)}


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_report(payload: RegisterReportRequest, db=Depends(_require_mysql)) -> dict:
    existing = db.get_signed_report(payload.report_id)
    if existing:
        return {"ok": True, "report": existing, "already_exists": True}

    created_at = _utc_now()
    canonical_digest_body = {
        "report_id": payload.report_id,
        "device_id": payload.device_id,
        "port_code": payload.port_code,
        "data_mode": payload.data_mode,
        "from_iso": payload.from_iso,
        "to_iso": payload.to_iso,
        "telemetry_count": payload.telemetry_count,
        "notes_count": payload.notes_count,
        "alerts_count": payload.alerts_count,
        "prepared_by_id": payload.prepared_by_id,
        "summary": payload.summary_snapshot,
    }
    sha = _compute_payload_sha256(canonical_digest_body)
    row = db.create_signed_report(
        {
            "report_id": payload.report_id,
            "device_id": payload.device_id,
            "port_code": payload.port_code.upper(),
            "port_name": payload.port_name,
            "data_mode": payload.data_mode,
            "from_iso": payload.from_iso,
            "to_iso": payload.to_iso,
            "telemetry_count": payload.telemetry_count,
            "notes_count": payload.notes_count,
            "alerts_count": payload.alerts_count,
            "prepared_by_id": payload.prepared_by_id,
            "prepared_by_name": payload.prepared_by_name,
            "payload_sha256": sha,
            "created_at": created_at,
        }
    )
    return {"ok": True, "report": row}


@router.post("/{report_id}/verify")
async def approve_and_sign_report(
    payload: ApproveReportRequest,
    report_id: str = Path(..., min_length=6, max_length=64),
    db=Depends(_require_mysql),
) -> dict:
    report = db.get_signed_report(report_id)
    if not report:
        raise HTTPException(status_code=404, detail=f"Report '{report_id}' not found in MySQL.")

    approver = db.find_authorized_approver(payload.approver_id)
    if not approver:
        raise HTTPException(
            status_code=403,
            detail=(
                f"ID '{payload.approver_id}' is not an authorized Lab Engineer or registered Account ID. "
                "Digital signature denied."
            ),
        )

    verified_at = _utc_now()
    sig = _compute_signature_hmac(
        report["report_id"],
        report["payload_sha256"],
        approver["id"],
        verified_at,
    )
    updated = db.approve_signed_report(
        report_id=report["report_id"],
        approver_id=approver["id"],
        approver_name=approver["name"],
        approver_role=approver["role"],
        signature_hmac=sig,
        verified_at=verified_at,
        approval_note=payload.approval_note or "",
    )
    return {"ok": True, "verified": True, "report": updated}


@router.get("/{report_id}/verify-status")
async def check_report_signature(
    report_id: str = Path(..., min_length=6, max_length=64),
    db=Depends(_require_mysql),
) -> dict:
    report = db.get_signed_report(report_id)
    if not report:
        raise HTTPException(status_code=404, detail="Report not found.")

    if report["approval_status"] != "VERIFIED" or not report.get("signature_hmac") or not report.get("verified_at"):
        return {
            "ok": True,
            "report_id": report_id,
            "approval_status": report["approval_status"],
            "signature_valid": False,
            "report": report,
        }

    expected = _compute_signature_hmac(
        report["report_id"],
        report["payload_sha256"],
        report["approved_by_engineer_id"],
        report["verified_at"],
    )
    valid = hmac.compare_digest(expected, report["signature_hmac"])
    return {
        "ok": True,
        "report_id": report_id,
        "approval_status": report["approval_status"],
        "signature_valid": valid,
        "report": report,
    }
