-- ---------- identity ----------
CREATE TABLE users (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(30),
  role VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER',
  language VARCHAR(5) NOT NULL DEFAULT 'en',
  active TINYINT(1) NOT NULL DEFAULT 1,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until DATETIME(3),
  totp_secret VARCHAR(255),
  totp_enabled TINYINT(1) NOT NULL DEFAULT 0,
  totp_last_step BIGINT,
  deletion_requested_at DATETIME(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  -- The database itself refuses a second owner: NULLs may repeat, the value 1 may not.
  owner_guard TINYINT GENERATED ALWAYS AS (CASE WHEN role = 'SUPER_ADMIN' THEN 1 ELSE NULL END) STORED,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_single_owner (owner_guard),
  KEY ix_users_created (created_at),
  CONSTRAINT ck_role CHECK (role IN ('CUSTOMER','ASTROLOGER','SUPER_ADMIN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE user_sessions (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  refresh_hash CHAR(64) NOT NULL,
  previous_hash CHAR(64),
  ip VARCHAR(64), user_agent VARCHAR(255),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  rotated_at DATETIME(3),
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3),
  KEY ix_session_user (user_id),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE login_history (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT, email VARCHAR(190) NOT NULL, success TINYINT(1) NOT NULL,
  reason VARCHAR(60), ip VARCHAR(64), user_agent VARCHAR(255),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_login_user (user_id, created_at),
  CONSTRAINT fk_login_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE password_resets (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  used_at DATETIME(3),
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE audit_chain (id TINYINT NOT NULL PRIMARY KEY, last_hash CHAR(64) NOT NULL) ENGINE=InnoDB;
INSERT INTO audit_chain VALUES (1, REPEAT('0', 64));

CREATE TABLE audit_logs (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_id BIGINT, actor VARCHAR(190) NOT NULL,
  action VARCHAR(60) NOT NULL, entity VARCHAR(60), entity_id VARCHAR(60),
  before_json TEXT, after_json TEXT,
  ip VARCHAR(64), user_agent VARCHAR(255),
  created_at DATETIME(3) NOT NULL,
  prev_hash CHAR(64) NOT NULL, hash CHAR(64) NOT NULL,
  KEY ix_audit_created (created_at), KEY ix_audit_entity (entity, entity_id), KEY ix_audit_action (action)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- catalogue ----------
ALTER TABLE services
  ADD COLUMN slug VARCHAR(120), ADD COLUMN category VARCHAR(60) NOT NULL DEFAULT 'Consultation',
  ADD COLUMN price_usd DECIMAL(10,2), ADD COLUMN discount_percent INT NOT NULL DEFAULT 0,
  ADD COLUMN delivery_type VARCHAR(20) NOT NULL DEFAULT 'LIVE',
  ADD COLUMN featured TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN sort_order INT NOT NULL DEFAULT 0,
  ADD COLUMN deleted_at DATETIME(3), ADD COLUMN version BIGINT NOT NULL DEFAULT 0,
  MODIFY COLUMN image_url VARCHAR(500);
UPDATE services SET slug = CONCAT('service-', id) WHERE slug IS NULL;
UPDATE services SET active = 1 WHERE active IS NULL;
ALTER TABLE services ADD UNIQUE KEY uq_service_slug (slug);

CREATE TABLE astrologers (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL, bio TEXT, languages VARCHAR(120), specialities VARCHAR(255),
  experience_years INT, photo_url VARCHAR(500),
  timezone VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE astrologer_hours (
  astrologer_id BIGINT NOT NULL, weekday TINYINT NOT NULL, start_time TIME NOT NULL, end_time TIME NOT NULL,
  PRIMARY KEY (astrologer_id, weekday, start_time),
  CONSTRAINT fk_hours_astrologer FOREIGN KEY (astrologer_id) REFERENCES astrologers(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE coupons (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL, kind VARCHAR(10) NOT NULL, amount DECIMAL(10,2) NOT NULL,
  min_purchase DECIMAL(10,2) NOT NULL DEFAULT 0, service_id BIGINT,
  usage_limit INT, used_count INT NOT NULL DEFAULT 0, expires_at DATETIME(3),
  active TINYINT(1) NOT NULL DEFAULT 1, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_coupon (code),
  CONSTRAINT fk_coupon_service FOREIGN KEY (service_id) REFERENCES services(id),
  CONSTRAINT ck_coupon CHECK (kind IN ('PERCENT','FIXED') AND amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- bookings ----------
ALTER TABLE bookings
  ADD COLUMN user_id BIGINT, ADD COLUMN astrologer_id BIGINT,
  ADD COLUMN service_name VARCHAR(255), ADD COLUMN list_price DECIMAL(10,2),
  ADD COLUMN discount DECIMAL(10,2) NOT NULL DEFAULT 0, ADD COLUMN price DECIMAL(10,2),
  ADD COLUMN price_usd DECIMAL(10,2), ADD COLUMN coupon_code VARCHAR(40),
  ADD COLUMN starts_at DATETIME(3), ADD COLUMN ends_at DATETIME(3), ADD COLUMN hold_until DATETIME(3),
  ADD COLUMN access_hash CHAR(64), ADD COLUMN internal_notes TEXT,
  ADD COLUMN reminder_sent TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN version BIGINT NOT NULL DEFAULT 0,
  ADD KEY ix_booking_user (user_id), ADD KEY ix_booking_created (created_at), ADD KEY ix_booking_starts (starts_at),
  ADD CONSTRAINT fk_booking_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_booking_astrologer FOREIGN KEY (astrologer_id) REFERENCES astrologers(id);
-- Freeze the price older bookings were made at, so later price edits never change history.
UPDATE bookings b JOIN services s ON s.id = b.service_id
  SET b.service_name = s.title, b.list_price = s.price, b.price = s.price WHERE b.price IS NULL;

-- One row per 15-minute cell. The primary key is what makes double booking impossible.
CREATE TABLE booking_cells (
  astrologer_id BIGINT NOT NULL, cell_start DATETIME NOT NULL, booking_id BIGINT NOT NULL,
  PRIMARY KEY (astrologer_id, cell_start), KEY ix_cell_booking (booking_id),
  CONSTRAINT fk_cell_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  CONSTRAINT fk_cell_astrologer FOREIGN KEY (astrologer_id) REFERENCES astrologers(id)
) ENGINE=InnoDB;

-- ---------- payments ----------
CREATE TABLE payments (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  booking_id BIGINT NOT NULL, provider VARCHAR(20) NOT NULL,
  provider_order_id VARCHAR(120) NOT NULL, provider_payment_id VARCHAR(120),
  amount_minor BIGINT NOT NULL, currency CHAR(3) NOT NULL,
  refunded_minor BIGINT NOT NULL DEFAULT 0, status VARCHAR(24) NOT NULL DEFAULT 'CREATED',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), paid_at DATETIME(3),
  UNIQUE KEY uq_payment_order (provider, provider_order_id), KEY ix_payment_booking (booking_id),
  KEY ix_payment_paid (paid_at),
  CONSTRAINT fk_payment_booking FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT ck_payment_status CHECK (status IN ('CREATED','PENDING','SUCCESS','FAILED','REFUND_PENDING','PARTIALLY_REFUNDED','REFUNDED')),
  CONSTRAINT ck_refund CHECK (refunded_minor BETWEEN 0 AND amount_minor)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE refunds (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT NOT NULL, provider_refund_id VARCHAR(120), amount_minor BIGINT NOT NULL,
  status VARCHAR(20) NOT NULL, reason VARCHAR(255),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), processed_at DATETIME(3),
  UNIQUE KEY uq_refund (provider_refund_id), KEY ix_refund_payment (payment_id),
  CONSTRAINT fk_refund_payment FOREIGN KEY (payment_id) REFERENCES payments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE payment_events (
  provider VARCHAR(20) NOT NULL, event_id VARCHAR(120) NOT NULL, type VARCHAR(80) NOT NULL,
  received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (provider, event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- astrology ----------
CREATE TABLE birth_profiles (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL,
  label VARCHAR(120) NOT NULL, gender VARCHAR(10), birth_date DATE NOT NULL, birth_time TIME NOT NULL,
  place VARCHAR(190) NOT NULL, latitude DOUBLE NOT NULL, longitude DOUBLE NOT NULL, timezone VARCHAR(60) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_profile_user (user_id),
  CONSTRAINT fk_profile_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE astrology_reports (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, birth_profile_id BIGINT,
  topic VARCHAR(40) NOT NULL, language VARCHAR(5) NOT NULL, content MEDIUMTEXT NOT NULL,
  chart_json MEDIUMTEXT NOT NULL, engine_version VARCHAR(40) NOT NULL, prompt_version INT, model VARCHAR(80),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), KEY ix_report_user (user_id),
  CONSTRAINT fk_report_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_report_profile FOREIGN KEY (birth_profile_id) REFERENCES birth_profiles(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- AI ----------
CREATE TABLE ai_conversations (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, birth_profile_id BIGINT,
  title VARCHAR(160) NOT NULL, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), KEY ix_conv_user (user_id),
  CONSTRAINT fk_conv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_conv_profile FOREIGN KEY (birth_profile_id) REFERENCES birth_profiles(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_messages (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, conversation_id BIGINT NOT NULL, role VARCHAR(10) NOT NULL,
  content MEDIUMTEXT NOT NULL, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), KEY ix_msg_conv (conversation_id, id),
  CONSTRAINT fk_msg_conv FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_prompts (
  version INT NOT NULL AUTO_INCREMENT PRIMARY KEY, content MEDIUMTEXT NOT NULL, note VARCHAR(190),
  published TINYINT(1) NOT NULL DEFAULT 0, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_usage (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, user_id BIGINT, kind VARCHAR(20) NOT NULL, model VARCHAR(80),
  input_tokens INT NOT NULL DEFAULT 0, output_tokens INT NOT NULL DEFAULT 0, cost_usd DECIMAL(12,6) NOT NULL DEFAULT 0,
  error VARCHAR(255), created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_usage_user (user_id, created_at), KEY ix_usage_created (created_at),
  CONSTRAINT fk_usage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ai_documents (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, title VARCHAR(190) NOT NULL, content MEDIUMTEXT NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FULLTEXT KEY ft_doc (title, content)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- content ----------
CREATE TABLE content_items (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, type VARCHAR(10) NOT NULL, slug VARCHAR(160) NOT NULL,
  title VARCHAR(190) NOT NULL, excerpt VARCHAR(500), body MEDIUMTEXT NOT NULL, cover_url VARCHAR(500),
  category VARCHAR(80), tags VARCHAR(255), author VARCHAR(120), featured TINYINT(1) NOT NULL DEFAULT 0,
  status VARCHAR(12) NOT NULL DEFAULT 'DRAFT', publish_at DATETIME(3),
  seo_title VARCHAR(190), seo_description VARCHAR(320), canonical_url VARCHAR(500), og_image VARCHAR(500),
  noindex TINYINT(1) NOT NULL DEFAULT 0, version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_content_slug (type, slug), KEY ix_content_pub (type, status, publish_at),
  CONSTRAINT ck_content CHECK (type IN ('PAGE','ARTICLE') AND status IN ('DRAFT','PUBLISHED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE content_versions (
  content_id BIGINT NOT NULL, version INT NOT NULL, snapshot MEDIUMTEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (content_id, version),
  CONSTRAINT fk_version_content FOREIGN KEY (content_id) REFERENCES content_items(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE settings (
  name VARCHAR(60) NOT NULL PRIMARY KEY, value MEDIUMTEXT NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE redirects (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, from_path VARCHAR(255) NOT NULL, to_path VARCHAR(500) NOT NULL,
  UNIQUE KEY uq_redirect (from_path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE media (
  id CHAR(36) NOT NULL PRIMARY KEY, name VARCHAR(190) NOT NULL, folder VARCHAR(80) NOT NULL DEFAULT '',
  mime VARCHAR(60) NOT NULL, size_bytes INT NOT NULL, width INT, height INT, alt_text VARCHAR(255),
  data LONGBLOB NOT NULL, small LONGBLOB, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_media_folder (folder)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- communication ----------
CREATE TABLE notification_templates (
  code VARCHAR(40) NOT NULL, channel VARCHAR(10) NOT NULL, subject VARCHAR(190), body TEXT NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1, PRIMARY KEY (code, channel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE notifications (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, code VARCHAR(40) NOT NULL, channel VARCHAR(10) NOT NULL,
  recipient VARCHAR(190) NOT NULL, subject VARCHAR(190), body TEXT NOT NULL, booking_id BIGINT,
  status VARCHAR(12) NOT NULL DEFAULT 'PENDING', attempts INT NOT NULL DEFAULT 0, error VARCHAR(255),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), sent_at DATETIME(3),
  KEY ix_notif_status (status, id), CONSTRAINT fk_notif_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE support_messages (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL, email VARCHAR(190) NOT NULL,
  message TEXT NOT NULL, handled TINYINT(1) NOT NULL DEFAULT 0, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO notification_templates (code, channel, subject, body) VALUES
 ('BOOKING_CREATED','EMAIL','We have your booking #{{bookingId}}','Namaste {{name}},\n\nWe have received your request for {{service}}. {{when}}\nPlease complete the payment to confirm it.\n\nconsultASTRO'),
 ('PAYMENT_CONFIRMED','EMAIL','Booking #{{bookingId}} is confirmed','Namaste {{name}},\n\nYour payment of {{amount}} for {{service}} was received and your booking is confirmed. {{when}}\n\nconsultASTRO'),
 ('BOOKING_CANCELLED','EMAIL','Booking #{{bookingId}} was cancelled','Namaste {{name}},\n\nYour booking for {{service}} has been cancelled. If a refund is due, we will email you when it is processed.\n\nconsultASTRO'),
 ('BOOKING_RESCHEDULED','EMAIL','Booking #{{bookingId}} has a new time','Namaste {{name}},\n\nYour consultation for {{service}} has moved. {{when}}\n\nconsultASTRO'),
 ('APPOINTMENT_REMINDER','EMAIL','Your consultation is coming up','Namaste {{name}},\n\nThis is a reminder for {{service}}. {{when}}\n\nconsultASTRO'),
 ('REFUND_PROCESSED','EMAIL','Refund for booking #{{bookingId}}','Namaste {{name}},\n\nA refund of {{amount}} has been processed for {{service}}. Banks usually take a few working days to show it.\n\nconsultASTRO'),
 ('REPORT_READY','EMAIL','Your report is ready','Namaste {{name}},\n\nYour report for {{service}} is ready. Please sign in to your dashboard to read it.\n\nconsultASTRO'),
 ('PASSWORD_RESET','EMAIL','Reset your consultASTRO password','Namaste {{name}},\n\nUse this link within 30 minutes to choose a new password:\n{{link}}\n\nIf you did not ask for this, you can ignore this email.'),
 ('PAYMENT_CONFIRMED','WHATSAPP','payment_confirmed','{{name}}|{{service}}|{{bookingId}}'),
 ('APPOINTMENT_REMINDER','WHATSAPP','appointment_reminder','{{name}}|{{service}}|{{when}}');
