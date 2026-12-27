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
