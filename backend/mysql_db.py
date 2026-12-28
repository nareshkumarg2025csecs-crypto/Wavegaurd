"""MySQL 8.0 database layer for WAVEGUARD ESP32 coordinates & login users."""
from __future__ import annotations

import os
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Iterator, List, Optional

import pymysql
from pymysql.cursors import DictCursor

from .location_models import (
    ALLOWED_CONFIDENCE,
    ALLOWED_SOURCES,
    haversine_meters,
    utc_now_iso,
)


class MySQLDatabase:
    def __init__(
        self,
        *,
        host: Optional[str] = None,
        port: Optional[int] = None,
        user: Optional[str] = None,
        password: Optional[str] = None,
        database: Optional[str] = None,
    ) -> None:
        self.host = host or os.getenv("MYSQL_HOST", "127.0.0.1")
        self.port = int(port or os.getenv("MYSQL_PORT", "3306"))
        self.user = user or os.getenv("MYSQL_USER", "root")
        self.password = password if password is not None else os.getenv("MYSQL_PASSWORD", "")
        self.database = database or os.getenv("MYSQL_DATABASE", "waveguard")
        self.engine = "mysql"
        self.init_schema()

    @contextmanager
    def _connect(self, select_db: bool = True) -> Iterator[pymysql.connections.Connection]:
        conn = pymysql.connect(
            host=self.host,
            port=self.port,
            user=self.user,
            password=self.password,
            database=self.database if select_db else None,
            charset="utf8mb4",
            cursorclass=DictCursor,
            autocommit=False,
            connect_timeout=8,
        )
        try:
            yield conn
        finally:
            conn.close()

    def init_schema(self) -> None:
        # 1. Ensure database exists
        with self._connect(select_db=False) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"CREATE DATABASE IF NOT EXISTS `{self.database}` "
                    "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
                )
            conn.commit()

        # 2. Ensure tables exist
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS users (
                        id CHAR(36) PRIMARY KEY,
                        email VARCHAR(255) NOT NULL UNIQUE,
                        name VARCHAR(120) NOT NULL,
                        role VARCHAR(64) NOT NULL DEFAULT 'Marine Engineer',
                        password_hash VARCHAR(255) NOT NULL,
                        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        last_login_at DATETIME NULL,
                        INDEX idx_users_email (email)
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS devices (
                        id VARCHAR(64) PRIMARY KEY,
                        name VARCHAR(160) NOT NULL,
                        status VARCHAR(24) NOT NULL DEFAULT 'offline',
                        last_seen DATETIME NULL
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS device_locations (
                        id BIGINT AUTO_INCREMENT PRIMARY KEY,
                        device_id VARCHAR(64) NOT NULL,
                        latitude DOUBLE NULL,
                        longitude DOUBLE NULL,
                        accuracy_m DOUBLE NULL,
                        source ENUM('WIFI_GEOLOCATION','IP_GEOLOCATION','MANUAL_REFERENCE','SIMULATED') NOT NULL,
                        ap_count INT NOT NULL DEFAULT 0,
                        confidence ENUM('HIGH_CONFIDENCE','MEDIUM_CONFIDENCE','LOW_CONFIDENCE','UNAVAILABLE') NOT NULL,
                        status VARCHAR(32) NOT NULL,
                        diagnostic_message VARCHAR(400) NOT NULL DEFAULT '',
                        jump_flagged TINYINT(1) NOT NULL DEFAULT 0,
                        timestamp VARCHAR(40) NOT NULL,
                        created_at VARCHAR(40) NOT NULL,
                        INDEX idx_device_locations_device_ts (device_id, timestamp, id)
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS locate_requests (
                        device_id VARCHAR(64) PRIMARY KEY,
                        requested_at VARCHAR(40) NOT NULL,
                        status VARCHAR(24) NOT NULL DEFAULT 'PENDING'
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS lab_engineers (
                        engineer_id VARCHAR(64) PRIMARY KEY,
                        name VARCHAR(120) NOT NULL,
                        role VARCHAR(64) NOT NULL DEFAULT 'Lab Engineer',
                        active TINYINT(1) NOT NULL DEFAULT 1,
                        created_at VARCHAR(40) NOT NULL
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS signed_reports (
                        report_id VARCHAR(64) PRIMARY KEY,
                        device_id VARCHAR(64) NOT NULL,
                        port_code VARCHAR(16) NOT NULL,
                        port_name VARCHAR(120) NOT NULL,
                        data_mode VARCHAR(24) NOT NULL,
                        from_iso VARCHAR(40) NOT NULL,
                        to_iso VARCHAR(40) NOT NULL,
                        telemetry_count INT NOT NULL DEFAULT 0,
                        notes_count INT NOT NULL DEFAULT 0,
                        alerts_count INT NOT NULL DEFAULT 0,
                        prepared_by_id VARCHAR(64) NOT NULL,
                        prepared_by_name VARCHAR(120) NOT NULL,
                        payload_sha256 CHAR(64) NOT NULL,
                        signature_hmac CHAR(64) NULL,
                        approval_status ENUM('PENDING','VERIFIED','REJECTED') NOT NULL DEFAULT 'PENDING',
                        approved_by_engineer_id VARCHAR(64) NULL,
                        approved_by_name VARCHAR(120) NULL,
                        approved_by_role VARCHAR(64) NULL,
                        approval_note VARCHAR(300) NULL,
                        created_at VARCHAR(40) NOT NULL,
                        verified_at VARCHAR(40) NULL,
                        INDEX idx_signed_reports_created (created_at),
                        INDEX idx_signed_reports_status (approval_status)
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS mobile_download_otps (
                        id BIGINT AUTO_INCREMENT PRIMARY KEY,
                        account_id VARCHAR(64) NOT NULL,
                        account_name VARCHAR(120) NOT NULL,
                        otp_code CHAR(6) NOT NULL,
                        active TINYINT(1) NOT NULL DEFAULT 1,
                        created_at VARCHAR(40) NOT NULL,
                        expires_at VARCHAR(40) NOT NULL,
                        INDEX idx_mobile_otp_account (account_id, active),
                        INDEX idx_mobile_otp_code (otp_code, active)
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS mobile_installs (
                        install_token CHAR(48) PRIMARY KEY,
                        account_id VARCHAR(64) NOT NULL,
                        account_name VARCHAR(120) NOT NULL,
                        user_agent VARCHAR(255) NOT NULL DEFAULT '',
                        status ENUM('ACTIVE','REVOKED') NOT NULL DEFAULT 'ACTIVE',
                        installed_at VARCHAR(40) NOT NULL,
                        last_seen_at VARCHAR(40) NOT NULL,
                        revoked_at VARCHAR(40) NULL,
                        INDEX idx_mobile_installs_account (account_id, status)
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS tsunami_otps (
                        id BIGINT AUTO_INCREMENT PRIMARY KEY,
                        engineer_id VARCHAR(64) NOT NULL,
                        engineer_name VARCHAR(120) NOT NULL,
                        otp_code CHAR(6) NOT NULL,
                        active TINYINT(1) NOT NULL DEFAULT 1,
                        created_at VARCHAR(40) NOT NULL,
                        expires_at VARCHAR(40) NOT NULL,
                        INDEX idx_tsunami_otp_eng (engineer_id, active)
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS tsunami_audit_log (
                        id BIGINT AUTO_INCREMENT PRIMARY KEY,
                        engineer_id VARCHAR(64) NOT NULL,
                        engineer_name VARCHAR(120) NOT NULL,
                        engineer_role VARCHAR(64) NOT NULL,
                        otp_code_used CHAR(6) NOT NULL,
                        authorized_at VARCHAR(40) NOT NULL,
                        scenario VARCHAR(32) NOT NULL DEFAULT 'TSUNAMI',
                        INDEX idx_tsunami_audit_ts (authorized_at)
                    ) ENGINE=InnoDB
                    """
                )
                cur.execute(
                    "INSERT IGNORE INTO devices (id, name, status) VALUES (%s, %s, %s)",
                    ("WAVEGUARD_001", "WaveGuard Prototype #1", "offline"),
                )
                # Seed default authorized Lab Engineer IDs (operators can add more via API)
                now_seed = utc_now_iso()
                for eng_id, eng_name, eng_role in (
                    ("WG-ENG-001", "Chief Marine Engineer", "Lead Lab Engineer"),
                    ("WG-ENG-002", "Senior Telemetry Engineer", "Lab Engineer"),
                ):
                    cur.execute(
                        "INSERT IGNORE INTO lab_engineers (engineer_id, name, role, active, created_at) VALUES (%s, %s, %s, 1, %s)",
                        (eng_id, eng_name, eng_role, now_seed),
                    )
            conn.commit()

    def ping(self) -> bool:
        try:
            with self._connect() as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT 1")
            return True
        except Exception:
            return False

    # ------------------------------------------------------------------
    # USER / LOGIN METHODS
    # ------------------------------------------------------------------
    def create_user(
        self, *, email: str, name: str, password_hash: str, role: str = "Marine Engineer"
    ) -> Dict[str, Any]:
        uid = str(uuid.uuid4())
        clean_email = email.strip().lower()
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO users (id, email, name, role, password_hash)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (uid, clean_email, name.strip(), role.strip(), password_hash),
                )
            conn.commit()
        return {"id": uid, "email": clean_email, "name": name.strip(), "role": role.strip()}

    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        clean_email = email.strip().lower()
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM users WHERE email = %s LIMIT 1", (clean_email,))
                return cur.fetchone()

    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT id, email, name, role, created_at, last_login_at FROM users WHERE id = %s LIMIT 1",
                    (user_id,),
                )
                return cur.fetchone()

    def update_last_login(self, user_id: str) -> None:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute("UPDATE users SET last_login_at = NOW() WHERE id = %s", (user_id,))
            conn.commit()

    # ------------------------------------------------------------------
    # ESP32 COORDINATE / WI-FI POSITIONING METHODS
    # ------------------------------------------------------------------
    def insert_location(
        self,
        *,
        device_id: str,
        latitude: Optional[float],
        longitude: Optional[float],
        accuracy_m: Optional[float],
        source: str,
        ap_count: int,
        confidence: str,
        status: str,
        diagnostic_message: str = "",
        jump_flagged: bool = False,
        timestamp: Optional[str] = None,
    ) -> Dict[str, Any]:
        if source not in ALLOWED_SOURCES:
            raise ValueError(f"Unsupported location source: {source}")
        if confidence not in ALLOWED_CONFIDENCE:
            raise ValueError(f"Unsupported confidence level: {confidence}")

        ts = timestamp or utc_now_iso()
        created = utc_now_iso()
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO device_locations (
                        device_id, latitude, longitude, accuracy_m, source,
                        ap_count, confidence, status, diagnostic_message,
                        jump_flagged, timestamp, created_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        device_id,
                        latitude,
                        longitude,
                        accuracy_m,
                        source,
                        int(ap_count),
                        confidence,
                        status,
                        diagnostic_message[:400],
                        1 if jump_flagged else 0,
                        ts,
                        created,
                    ),
                )
                new_id = cur.lastrowid
                cur.execute("SELECT * FROM device_locations WHERE id = %s", (new_id,))
                row = cur.fetchone()
            conn.commit()
        return self._row_to_public_dict(row)

    def get_latest_valid_location(self, device_id: str, stale_after_sec: int = 300) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT * FROM device_locations
                    WHERE device_id = %s AND latitude IS NOT NULL AND longitude IS NOT NULL
                    ORDER BY timestamp DESC, id DESC
                    LIMIT 1
                    """,
                    (device_id,),
                )
                row = cur.fetchone()
        return self._row_to_public_dict(row, stale_after_sec=stale_after_sec) if row else None

    def get_latest_attempt(self, device_id: str, stale_after_sec: int = 300) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT * FROM device_locations
                    WHERE device_id = %s
                    ORDER BY timestamp DESC, id DESC
                    LIMIT 1
                    """,
                    (device_id,),
                )
                row = cur.fetchone()
        return self._row_to_public_dict(row, stale_after_sec=stale_after_sec) if row else None

    def get_location_history(self, device_id: str, limit: int = 50, valid_only: bool = True) -> List[Dict[str, Any]]:
        limit = max(1, min(200, int(limit)))
        with self._connect() as conn:
            with conn.cursor() as cur:
                if valid_only:
                    cur.execute(
                        """
                        SELECT * FROM device_locations
                        WHERE device_id = %s AND latitude IS NOT NULL AND longitude IS NOT NULL
                        ORDER BY timestamp DESC, id DESC
                        LIMIT %s
                        """,
                        (device_id, limit),
                    )
                else:
                    cur.execute(
                        """
                        SELECT * FROM device_locations
                        WHERE device_id = %s
                        ORDER BY timestamp DESC, id DESC
                        LIMIT %s
                        """,
                        (device_id, limit),
                    )
                rows = cur.fetchall()

        results = [self._row_to_public_dict(r) for r in rows]
        for i in range(len(results) - 1):
            curr, prev = results[i], results[i + 1]
            if (
                curr["latitude"] is not None
                and prev["latitude"] is not None
                and curr["longitude"] is not None
                and prev["longitude"] is not None
            ):
                curr["distance_from_prev_m"] = round(
                    haversine_meters(prev["latitude"], prev["longitude"], curr["latitude"], curr["longitude"]),
                    1,
                )
            else:
                curr["distance_from_prev_m"] = None
        if results:
            results[-1]["distance_from_prev_m"] = None
        return results

    def set_locate_request(self, device_id: str, status: str = "PENDING") -> Dict[str, Any]:
        ts = utc_now_iso()
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO locate_requests (device_id, requested_at, status)
                    VALUES (%s, %s, %s)
                    ON DUPLICATE KEY UPDATE requested_at = VALUES(requested_at), status = VALUES(status)
                    """,
                    (device_id, ts, status),
                )
            conn.commit()
        return {"device_id": device_id, "requested_at": ts, "status": status}

    def upsert_device(self, device_id: str, name: Optional[str] = None, status: str = "online") -> None:
        dev_name = (name or f"WaveGuard ESP32 ({device_id})").strip()[:160]
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO devices (id, name, status, last_seen)
                    VALUES (%s, %s, %s, NOW())
                    ON DUPLICATE KEY UPDATE name = VALUES(name), status = VALUES(status), last_seen = NOW()
                    """,
                    (device_id, dev_name, status),
                )
            conn.commit()

    def list_devices_with_latest_location(self, stale_after_sec: int = 300) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT id, name, status, last_seen FROM devices ORDER BY id")
                devs = cur.fetchall()
        out: List[Dict[str, Any]] = []
        for d in devs:
            latest = self.get_latest_valid_location(d["id"], stale_after_sec=stale_after_sec)
            out.append(
                {
                    "device_id": d["id"],
                    "name": d["name"],
                    "status": d["status"],
                    "last_seen": d["last_seen"].isoformat() if d.get("last_seen") else None,
                    "location": latest,
                }
            )
        return out

    # ------------------------------------------------------------------
    # LAB ENGINEERS & DIGITALLY SIGNED REPORTS
    # ------------------------------------------------------------------
    def list_lab_engineers(self) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT engineer_id, name, role, active, created_at FROM lab_engineers WHERE active = 1 ORDER BY engineer_id"
                )
                return list(cur.fetchall())

    def upsert_lab_engineer(self, *, engineer_id: str, name: str, role: str = "Lab Engineer") -> Dict[str, Any]:
        ts = utc_now_iso()
        eid = engineer_id.strip()
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO lab_engineers (engineer_id, name, role, active, created_at)
                    VALUES (%s, %s, %s, 1, %s)
                    ON DUPLICATE KEY UPDATE name = VALUES(name), role = VALUES(role), active = 1
                    """,
                    (eid, name.strip(), role.strip(), ts),
                )
            conn.commit()
        return {"engineer_id": eid, "name": name.strip(), "role": role.strip(), "active": 1, "created_at": ts}

    def find_authorized_approver(self, approver_id: str) -> Optional[Dict[str, Any]]:
        aid = approver_id.strip()
        if not aid:
            return None
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT engineer_id AS id, name, role FROM lab_engineers WHERE engineer_id = %s AND active = 1 LIMIT 1",
                    (aid,),
                )
                eng = cur.fetchone()
                if eng:
                    return eng
                cur.execute(
                    "SELECT id, name, role FROM users WHERE id = %s LIMIT 1",
                    (aid,),
                )
                return cur.fetchone()

    def create_signed_report(self, record: Dict[str, Any]) -> Dict[str, Any]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO signed_reports (
                        report_id, device_id, port_code, port_name, data_mode,
                        from_iso, to_iso, telemetry_count, notes_count, alerts_count,
                        prepared_by_id, prepared_by_name, payload_sha256,
                        approval_status, created_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'PENDING', %s)
                    """,
                    (
                        record["report_id"],
                        record["device_id"],
                        record["port_code"],
                        record["port_name"],
                        record["data_mode"],
                        record["from_iso"],
                        record["to_iso"],
                        int(record["telemetry_count"]),
                        int(record["notes_count"]),
                        int(record["alerts_count"]),
                        record["prepared_by_id"],
                        record["prepared_by_name"],
                        record["payload_sha256"],
                        record["created_at"],
                    ),
                )
                cur.execute("SELECT * FROM signed_reports WHERE report_id = %s", (record["report_id"],))
                row = cur.fetchone()
            conn.commit()
        return row

    def get_signed_report(self, report_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM signed_reports WHERE report_id = %s LIMIT 1", (report_id,))
                return cur.fetchone()

    def approve_signed_report(
        self,
        *,
        report_id: str,
        approver_id: str,
        approver_name: str,
        approver_role: str,
        signature_hmac: str,
        verified_at: str,
        approval_note: str = "",
    ) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE signed_reports
                    SET approval_status = 'VERIFIED',
                        approved_by_engineer_id = %s,
                        approved_by_name = %s,
                        approved_by_role = %s,
                        signature_hmac = %s,
                        verified_at = %s,
                        approval_note = %s
                    WHERE report_id = %s
                    """,
                    (
                        approver_id,
                        approver_name,
                        approver_role,
                        signature_hmac,
                        verified_at,
                        approval_note[:300],
                        report_id,
                    ),
                )
                cur.execute("SELECT * FROM signed_reports WHERE report_id = %s LIMIT 1", (report_id,))
                row = cur.fetchone()
            conn.commit()
        return row

    def list_signed_reports(self, limit: int = 50) -> List[Dict[str, Any]]:
        limit = max(1, min(200, int(limit)))
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM signed_reports ORDER BY created_at DESC LIMIT %s", (limit,))
                return list(cur.fetchall())

    # ------------------------------------------------------------------
    # MOBILE APP 6-DIGIT OTP DOWNLOAD & ACCOUNT AUTO-WIPE
    # ------------------------------------------------------------------
    def create_mobile_otp(
        self, *, account_id: str, account_name: str, otp_code: str, created_at: str, expires_at: str
    ) -> Dict[str, Any]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE mobile_download_otps SET active = 0 WHERE account_id = %s AND active = 1",
                    (account_id,),
                )
                cur.execute(
                    """
                    INSERT INTO mobile_download_otps (account_id, account_name, otp_code, active, created_at, expires_at)
                    VALUES (%s, %s, %s, 1, %s, %s)
                    """,
                    (account_id, account_name, otp_code, created_at, expires_at),
                )
                oid = cur.lastrowid
                cur.execute("SELECT * FROM mobile_download_otps WHERE id = %s", (oid,))
                row = cur.fetchone()
            conn.commit()
        return row

    def get_active_mobile_otp(self, account_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT * FROM mobile_download_otps
                    WHERE account_id = %s AND active = 1
                    ORDER BY id DESC LIMIT 1
                    """,
                    (account_id,),
                )
                return cur.fetchone()

    def find_active_otp_by_code(self, otp_code: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT * FROM mobile_download_otps
                    WHERE otp_code = %s AND active = 1
                    ORDER BY id DESC LIMIT 1
                    """,
                    (otp_code.strip(),),
                )
                return cur.fetchone()

    def consume_mobile_otp(self, otp_id: int) -> None:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute("UPDATE mobile_download_otps SET active = 0 WHERE id = %s", (otp_id,))
            conn.commit()

    def create_mobile_install(
        self, *, install_token: str, account_id: str, account_name: str, user_agent: str
    ) -> Dict[str, Any]:
        ts = utc_now_iso()
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO mobile_installs (
                        install_token, account_id, account_name, user_agent,
                        status, installed_at, last_seen_at
                    ) VALUES (%s, %s, %s, %s, 'ACTIVE', %s, %s)
                    """,
                    (install_token, account_id, account_name, user_agent[:255], ts, ts),
                )
                cur.execute("SELECT * FROM mobile_installs WHERE install_token = %s", (install_token,))
                row = cur.fetchone()
            conn.commit()
        return row

    def get_mobile_install(self, install_token: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM mobile_installs WHERE install_token = %s LIMIT 1", (install_token,))
                row = cur.fetchone()
                if row and row.get("status") == "ACTIVE":
                    cur.execute(
                        "UPDATE mobile_installs SET last_seen_at = %s WHERE install_token = %s",
                        (utc_now_iso(), install_token),
                    )
                    conn.commit()
                return row

    def count_active_mobile_installs(self, account_id: str) -> int:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT COUNT(*) AS cnt FROM mobile_installs WHERE account_id = %s AND status = 'ACTIVE'",
                    (account_id,),
                )
                r = cur.fetchone()
                return int(r["cnt"]) if r else 0

    def revoke_account_and_mobile(self, account_id: str, delete_user_row: bool = True) -> Dict[str, int]:
        ts = utc_now_iso()
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE mobile_download_otps SET active = 0 WHERE account_id = %s",
                    (account_id,),
                )
                otps_cleared = cur.rowcount
                cur.execute(
                    """
                    UPDATE mobile_installs
                    SET status = 'REVOKED', revoked_at = %s
                    WHERE account_id = %s AND status = 'ACTIVE'
                    """,
                    (ts, account_id),
                )
                installs_revoked = cur.rowcount
                users_deleted = 0
                if delete_user_row:
                    cur.execute("DELETE FROM users WHERE id = %s", (account_id,))
                    users_deleted = cur.rowcount
            conn.commit()
        return {
            "otps_cleared": otps_cleared,
            "installs_revoked": installs_revoked,
            "users_deleted": users_deleted,
        }

    # ------------------------------------------------------------------
    # TSUNAMI SIMULATION LAB-ENGINEER OTP AUTHORIZATION & AUDIT LOG
    # ------------------------------------------------------------------
    def create_tsunami_otp(
        self, *, engineer_id: str, engineer_name: str, otp_code: str, created_at: str, expires_at: str
    ) -> Dict[str, Any]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE tsunami_otps SET active = 0 WHERE engineer_id = %s AND active = 1",
                    (engineer_id,),
                )
                cur.execute(
                    """
                    INSERT INTO tsunami_otps (engineer_id, engineer_name, otp_code, active, created_at, expires_at)
                    VALUES (%s, %s, %s, 1, %s, %s)
                    """,
                    (engineer_id, engineer_name, otp_code, created_at, expires_at),
                )
                oid = cur.lastrowid
                cur.execute("SELECT * FROM tsunami_otps WHERE id = %s", (oid,))
                row = cur.fetchone()
            conn.commit()
        return row

    def get_active_tsunami_otp(self, engineer_id: str, otp_code: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT * FROM tsunami_otps
                    WHERE engineer_id = %s AND otp_code = %s AND active = 1
                    ORDER BY id DESC LIMIT 1
                    """,
                    (engineer_id.strip(), otp_code.strip()),
                )
                return cur.fetchone()

    def consume_tsunami_otp(self, otp_id: int) -> None:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute("UPDATE tsunami_otps SET active = 0 WHERE id = %s", (otp_id,))
            conn.commit()

    def log_tsunami_authorization(
        self, *, engineer_id: str, engineer_name: str, engineer_role: str, otp_code_used: str, scenario: str = "TSUNAMI"
    ) -> Dict[str, Any]:
        ts = utc_now_iso()
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO tsunami_audit_log (
                        engineer_id, engineer_name, engineer_role, otp_code_used, authorized_at, scenario
                    ) VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (engineer_id, engineer_name, engineer_role, otp_code_used, ts, scenario),
                )
                lid = cur.lastrowid
                cur.execute("SELECT * FROM tsunami_audit_log WHERE id = %s", (lid,))
                row = cur.fetchone()
            conn.commit()
        return row

    def list_tsunami_audit(self, limit: int = 25) -> List[Dict[str, Any]]:
        limit = max(1, min(100, int(limit)))
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM tsunami_audit_log ORDER BY authorized_at DESC LIMIT %s", (limit,))
                return list(cur.fetchall())

    @staticmethod
    def _row_to_public_dict(row: Dict[str, Any], stale_after_sec: int = 300) -> Dict[str, Any]:
        ts_str = row["timestamp"]
        is_stale = False
        age_sec: Optional[float] = None
        try:
            dt = datetime.fromisoformat(str(ts_str).replace("Z", "+00:00"))
            age_sec = max(0.0, (datetime.now(timezone.utc) - dt).total_seconds())
            is_stale = age_sec > stale_after_sec
        except ValueError:
            is_stale = True

        return {
            "id": row["id"],
            "device_id": row["device_id"],
            "latitude": row["latitude"],
            "longitude": row["longitude"],
            "accuracy_m": row["accuracy_m"],
            "source": row["source"],
            "ap_count": row["ap_count"],
            "confidence": row["confidence"],
            "status": row["status"],
            "diagnostic_message": row["diagnostic_message"],
            "jump_flagged": bool(row["jump_flagged"]),
            "timestamp": ts_str,
            "age_seconds": round(age_sec, 1) if age_sec is not None else None,
            "is_stale": is_stale,
        }
