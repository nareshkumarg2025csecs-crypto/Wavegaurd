"""FastAPI authentication router backed by MySQL `users` table.

Uses PBKDF2-SHA256 salted password hashing (200k iterations) and HMAC-SHA256
signed expiring bearer tokens with zero external crypto dependencies.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])

TOKEN_TTL_SECONDS = 24 * 3600  # 24 hours
PBKDF2_ITERS = 200_000


def _get_secret() -> bytes:
    secret = os.getenv("AUTH_TOKEN_SECRET", "").strip()
    if not secret:
        # Ephemeral dev fallback if env var missing (invalidates tokens on restart)
        secret = "dev-ephemeral-change-me-in-backend-env"
    return secret.encode("utf-8")


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERS)
    return f"pbkdf2_sha256${PBKDF2_ITERS}${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, iter_s, salt_b64, digest_b64 = stored_hash.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        iters = int(iter_s)
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iters)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    payload = {"sub": user_id, "email": email, "exp": int(time.time()) + TOKEN_TTL_SECONDS}
    raw = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).rstrip(b"=")
    sig = hmac.new(_get_secret(), raw, hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).rstrip(b"=")
    return f"{raw.decode()}.{sig_b64.decode()}"


def decode_access_token(token: str) -> Optional[dict]:
    try:
        raw_s, sig_s = token.split(".", 1)
        raw = raw_s.encode()
        expected_sig = base64.urlsafe_b64encode(
            hmac.new(_get_secret(), raw, hashlib.sha256).digest()
        ).rstrip(b"=").decode()
        if not hmac.compare_digest(sig_s, expected_sig):
            return None
        padded = raw_s + "=" * (-len(raw_s) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode())
        if payload.get("exp", 0) < time.time():
            return None
        return payload
    except Exception:
        return None


class SignupRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    name: Optional[str] = Field(default=None, max_length=120)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


def get_db(request: Request):
    return request.app.state.location_db


def _clean_email(email: str) -> str:
    e = email.strip().lower()
    if "@" not in e or "." not in e.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    return e


@router.post("/signup", status_code=status.HTTP_201_CREATED)
async def signup(payload: SignupRequest, db=Depends(get_db)) -> dict:
    email = _clean_email(payload.email)
    if not hasattr(db, "get_user_by_email"):
        raise HTTPException(status_code=501, detail="User storage requires DB_ENGINE=mysql.")
    existing = db.get_user_by_email(email)
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    name = (payload.name or email.split("@")[0].replace(".", " ").replace("_", " ")).strip().title()
    user = db.create_user(email=email, name=name, password_hash=hash_password(payload.password))
    token = create_access_token(user["id"], user["email"])
    return {"ok": True, "access_token": token, "user": user}


@router.post("/login")
async def login(payload: LoginRequest, db=Depends(get_db)) -> dict:
    email = _clean_email(payload.email)
    if not hasattr(db, "get_user_by_email"):
        raise HTTPException(status_code=501, detail="User storage requires DB_ENGINE=mysql.")
    row = db.get_user_by_email(email)
    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    db.update_last_login(row["id"])
    user = {"id": row["id"], "email": row["email"], "name": row["name"], "role": row["role"]}
    token = create_access_token(user["id"], user["email"])
    return {"ok": True, "access_token": token, "user": user}


@router.get("/me")
async def me(authorization: Optional[str] = Header(default=None), db=Depends(get_db)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token.")
    token = authorization.split(" ", 1)[1].strip()
    claims = decode_access_token(token)
    if not claims:
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    user = db.get_user_by_id(claims["sub"])
    if not user:
        raise HTTPException(status_code=401, detail="Account no longer exists.")
    return {"ok": True, "user": {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"]}}


@router.post("/logout")
async def logout() -> dict:
    return {"ok": True}
