-- WAVEGUARD MySQL 8.0 Schema
-- Stores ESP32 Wi-Fi Positioning Coordinates & Operator Login Accounts

CREATE DATABASE IF NOT EXISTS waveguard
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE waveguard;

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(64) NOT NULL DEFAULT 'Marine Engineer',
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL,
  INDEX idx_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS devices (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'offline',
  last_seen DATETIME NULL
) ENGINE=InnoDB;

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
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS locate_requests (
  device_id VARCHAR(64) PRIMARY KEY,
  requested_at VARCHAR(40) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING'
) ENGINE=InnoDB;

INSERT IGNORE INTO devices (id, name, status)
VALUES ('WAVEGUARD_001', 'WaveGuard Prototype #1', 'offline');

CREATE TABLE IF NOT EXISTS lab_engineers (
  engineer_id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(64) NOT NULL DEFAULT 'Lab Engineer',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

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
) ENGINE=InnoDB;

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
) ENGINE=InnoDB;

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
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tsunami_otps (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  engineer_id VARCHAR(64) NOT NULL,
  engineer_name VARCHAR(120) NOT NULL,
  otp_code CHAR(6) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL,
  expires_at VARCHAR(40) NOT NULL,
  INDEX idx_tsunami_otp_eng (engineer_id, active)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tsunami_audit_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  engineer_id VARCHAR(64) NOT NULL,
  engineer_name VARCHAR(120) NOT NULL,
  engineer_role VARCHAR(64) NOT NULL,
  otp_code_used CHAR(6) NOT NULL,
  authorized_at VARCHAR(40) NOT NULL,
  scenario VARCHAR(32) NOT NULL DEFAULT 'TSUNAMI',
  INDEX idx_tsunami_audit_ts (authorized_at)
) ENGINE=InnoDB;
