-- MySQL 8 / MariaDB 10.5+. Waktu disimpan sebagai epoch milidetik (BIGINT), boolean sebagai TINYINT(1).
-- Satu pernyataan per blok, dipisah baris kosong; dijalankan berurutan saat startup (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(16) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at BIGINT NOT NULL,
  last_active_at BIGINT NULL,
  CONSTRAINT users_role_chk CHECK (role IN ('admin', 'pengguna'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(64) NOT NULL PRIMARY KEY, -- sha256 dari token cookie
  user_id CHAR(36) NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  INDEX sessions_user (user_id),
  CONSTRAINT sessions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS coops (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  location VARCHAR(120) NOT NULL DEFAULT '',
  flock_count INT NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL DEFAULT 'aktif',
  created_at BIGINT NOT NULL,
  CONSTRAINT coops_status_chk CHECK (status IN ('aktif', 'nonaktif'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS coop_members (
  coop_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  PRIMARY KEY (coop_id, user_id),
  CONSTRAINT coop_members_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id) ON DELETE CASCADE,
  CONSTRAINT coop_members_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS devices (
  id CHAR(36) NOT NULL PRIMARY KEY,
  coop_id CHAR(36) NOT NULL,
  name VARCHAR(80) NOT NULL,
  type VARCHAR(16) NOT NULL DEFAULT 'esp',
  api_key_hash CHAR(64) NULL UNIQUE,
  firmware VARCHAR(32) NULL,
  rssi INT NULL,
  last_seen_at BIGINT NULL,
  created_at BIGINT NOT NULL,
  CONSTRAINT devices_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id),
  CONSTRAINT devices_type_chk CHECK (type IN ('esp', 'sensor', 'actuator', 'camera'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS telemetry (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  device_id CHAR(36) NOT NULL,
  coop_id CHAR(36) NOT NULL,
  recorded_at BIGINT NOT NULL,
  temperature_c DOUBLE NULL,
  humidity_pct DOUBLE NULL,
  INDEX telemetry_coop_time (coop_id, recorded_at),
  CONSTRAINT telemetry_device_fk FOREIGN KEY (device_id) REFERENCES devices(id),
  CONSTRAINT telemetry_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Log dari ESP32 (jejak sebelum restart + log boot sekarang), untuk halaman admin "Log perangkat".
CREATE TABLE IF NOT EXISTS device_logs (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  device_id CHAR(36) NOT NULL,
  received_at BIGINT NOT NULL,
  kind VARCHAR(8) NOT NULL,
  firmware VARCHAR(32) NULL,
  reset_reason VARCHAR(80) NULL,
  uptime_s INT NULL,
  previous_log MEDIUMTEXT NULL,
  log MEDIUMTEXT NOT NULL,
  INDEX device_logs_device_time (device_id, received_at),
  CONSTRAINT device_logs_device_fk FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  CONSTRAINT device_logs_kind_chk CHECK (kind IN ('boot', 'berkala'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS actuator_state (
  coop_id CHAR(36) NOT NULL,
  actuator VARCHAR(16) NOT NULL,
  is_on TINYINT(1) NOT NULL,
  params TEXT NOT NULL,
  reported_at BIGINT NOT NULL,
  PRIMARY KEY (coop_id, actuator),
  CONSTRAINT actuator_state_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id) ON DELETE CASCADE,
  CONSTRAINT actuator_state_chk CHECK (actuator IN ('water_pump', 'music', 'lighting'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS commands (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  coop_id CHAR(36) NOT NULL,
  actuator VARCHAR(16) NOT NULL,
  payload TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending',
  requested_by CHAR(36) NULL,
  created_at BIGINT NOT NULL,
  sent_at BIGINT NULL,
  done_at BIGINT NULL,
  error VARCHAR(200) NULL,
  INDEX commands_coop_status (coop_id, status),
  CONSTRAINT commands_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id),
  CONSTRAINT commands_user_fk FOREIGN KEY (requested_by) REFERENCES users(id),
  CONSTRAINT commands_status_chk CHECK (status IN ('pending', 'sent', 'done', 'failed', 'expired'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_id CHAR(36) NULL,
  action VARCHAR(64) NOT NULL,
  target_type VARCHAR(32) NOT NULL,
  target_id VARCHAR(64) NULL,
  detail TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  CONSTRAINT audit_log_actor_fk FOREIGN KEY (actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Catatan telur harian per kandang. version naik tiap simpan, untuk mendeteksi dua orang yang mengubah bersamaan.
CREATE TABLE IF NOT EXISTS egg_logs (
  coop_id CHAR(36) NOT NULL,
  log_date CHAR(10) NOT NULL, -- YYYY-MM-DD menurut kalender pengguna
  egg_count INT NOT NULL,
  flock_count INT NOT NULL, -- jumlah ayam saat dicatat, untuk persentase produksi
  note VARCHAR(200) NOT NULL DEFAULT '',
  version INT NOT NULL DEFAULT 1,
  updated_by CHAR(36) NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (coop_id, log_date),
  CONSTRAINT egg_logs_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id) ON DELETE CASCADE,
  CONSTRAINT egg_logs_user_fk FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT egg_logs_count_chk CHECK (egg_count >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Mutasi populasi: ayam mati, afkir (dikeluarkan), atau tambahan. flock_after = jumlah ayam sesudah mutasi.
CREATE TABLE IF NOT EXISTS flock_events (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  coop_id CHAR(36) NOT NULL,
  event_date CHAR(10) NOT NULL,
  kind VARCHAR(16) NOT NULL,
  count INT NOT NULL,
  flock_after INT NOT NULL,
  note VARCHAR(200) NOT NULL DEFAULT '',
  created_by CHAR(36) NULL,
  created_at BIGINT NOT NULL,
  INDEX flock_events_coop_date (coop_id, event_date),
  CONSTRAINT flock_events_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id) ON DELETE CASCADE,
  CONSTRAINT flock_events_user_fk FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT flock_events_kind_chk CHECK (kind IN ('mati', 'afkir', 'tambah')),
  CONSTRAINT flock_events_count_chk CHECK (count > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Catatan keuangan kandang: biaya (bibit, pakan, dst) dan penjualan ayam. amount = total Rupiah.
CREATE TABLE IF NOT EXISTS finance_entries (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  coop_id CHAR(36) NOT NULL,
  entry_date CHAR(10) NOT NULL,
  kind VARCHAR(8) NOT NULL,
  category VARCHAR(16) NOT NULL,
  qty INT NULL,
  amount BIGINT NOT NULL,
  note VARCHAR(200) NOT NULL DEFAULT '',
  created_by CHAR(36) NULL,
  created_at BIGINT NOT NULL,
  INDEX finance_coop_date (coop_id, entry_date),
  CONSTRAINT finance_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id) ON DELETE CASCADE,
  CONSTRAINT finance_user_fk FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT finance_kind_chk CHECK (kind IN ('biaya', 'jual')),
  CONSTRAINT finance_amount_chk CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Ambang peringatan dan jadwal lampu per kandang. Kolom NULL = tidak dipakai.
CREATE TABLE IF NOT EXISTS coop_rules (
  coop_id CHAR(36) NOT NULL PRIMARY KEY,
  temp_min DOUBLE NULL,
  temp_max DOUBLE NULL,
  hum_min DOUBLE NULL,
  hum_max DOUBLE NULL,
  offline_min INT NULL,
  light_schedule TEXT NOT NULL, -- JSON [{"on":"05:00","off":"07:00"}]
  light_last VARCHAR(16) NULL, -- 'YYYY-MM-DD HH:MM' jadwal terakhir yang dijalankan, agar tidak dobel
  updated_by CHAR(36) NULL,
  updated_at BIGINT NOT NULL,
  CONSTRAINT coop_rules_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id) ON DELETE CASCADE,
  CONSTRAINT coop_rules_user_fk FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Peringatan otomatis. resolved_at NULL = masih aktif; satu peringatan aktif per jenis per kandang.
CREATE TABLE IF NOT EXISTS alerts (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  coop_id CHAR(36) NOT NULL,
  kind VARCHAR(16) NOT NULL,
  value DOUBLE NULL,
  threshold DOUBLE NULL,
  started_at BIGINT NOT NULL,
  resolved_at BIGINT NULL,
  INDEX alerts_coop_open (coop_id, resolved_at),
  INDEX alerts_started (started_at),
  CONSTRAINT alerts_coop_fk FOREIGN KEY (coop_id) REFERENCES coops(id) ON DELETE CASCADE,
  CONSTRAINT alerts_kind_chk CHECK (kind IN ('temp_high', 'temp_low', 'hum_high', 'hum_low', 'offline'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
