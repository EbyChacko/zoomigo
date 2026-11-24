CREATE TABLE IF NOT EXISTS schools (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  address TEXT NOT NULL,
  eircode TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Europe/Dublin',
  opens_at TEXT NOT NULL,
  closes_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  auth_user_id TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','driver','parent')),
  phone TEXT,
  address TEXT,
  eircode TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('pending','approved','rejected')),
  email_verified_at BIGINT,
  password_hash TEXT,
  password_salt TEXT,
  password_iterations INTEGER,
  created_by BIGINT REFERENCES users(id),
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, active);

CREATE TABLE IF NOT EXISTS email_verification_challenges (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('driver','parent')),
  phone TEXT NOT NULL,
  address TEXT,
  eircode TEXT,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_iterations INTEGER NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  resend_available_at BIGINT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_verification_expiry
  ON email_verification_challenges(expires_at);

CREATE TABLE IF NOT EXISTS sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_expires ON sessions(user_id, expires_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  email TEXT PRIMARY KEY,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  window_started_at BIGINT NOT NULL,
  locked_until BIGINT
);

CREATE TABLE IF NOT EXISTS auth_email_send_budget (
  window_start BIGINT PRIMARY KEY,
  send_count INTEGER NOT NULL CHECK (send_count > 0)
);

CREATE TABLE IF NOT EXISTS password_reset_challenges (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  resend_available_at BIGINT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_password_reset_expiry
  ON password_reset_challenges(expires_at);

CREATE TABLE IF NOT EXISTS school_memberships (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  school_id BIGINT NOT NULL REFERENCES schools(id),
  UNIQUE(user_id, school_id)
);
CREATE INDEX IF NOT EXISTS idx_school_memberships_school ON school_memberships(school_id);

CREATE TABLE IF NOT EXISTS children (
  id BIGSERIAL PRIMARY KEY,
  parent_id BIGINT NOT NULL REFERENCES users(id),
  school_id BIGINT NOT NULL REFERENCES schools(id),
  full_name TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  nickname TEXT,
  gender TEXT CHECK (gender IN ('male','female')),
  date_of_birth TEXT,
  age INTEGER,
  class_name TEXT,
  school_name TEXT,
  school_address TEXT,
  school_eircode TEXT,
  school_opens_at TEXT,
  school_closes_at TEXT,
  home_address TEXT,
  home_eircode TEXT,
  photo_key TEXT,
  photo_content_type TEXT,
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_children_parent ON children(parent_id);
CREATE INDEX IF NOT EXISTS idx_children_school ON children(school_id);

CREATE TABLE IF NOT EXISTS driver_availability (
  id BIGSERIAL PRIMARY KEY,
  driver_id BIGINT NOT NULL REFERENCES users(id),
  service_date TEXT NOT NULL,
  available_from TEXT NOT NULL,
  available_until TEXT NOT NULL,
  available INTEGER NOT NULL DEFAULT 1,
  UNIQUE(driver_id, service_date)
);
CREATE INDEX IF NOT EXISTS idx_driver_availability_date ON driver_availability(service_date, available);

CREATE TABLE IF NOT EXISTS pricing_rules (
  id BIGSERIAL PRIMARY KEY,
  school_id BIGINT REFERENCES schools(id),
  parent_id BIGINT REFERENCES users(id),
  price_per_child_per_leg DOUBLE PRECISION NOT NULL,
  effective_from TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_by BIGINT NOT NULL REFERENCES users(id),
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pricing_school_parent_active ON pricing_rules(school_id, parent_id, active);

CREATE TABLE IF NOT EXISTS trips (
  id BIGSERIAL PRIMARY KEY,
  parent_id BIGINT NOT NULL REFERENCES users(id),
  school_id BIGINT NOT NULL REFERENCES schools(id),
  service_date TEXT NOT NULL,
  pickup_time TEXT NOT NULL,
  return_time TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('school','home','both')),
  pickup_address TEXT NOT NULL,
  pickup_eircode TEXT NOT NULL,
  child_count INTEGER NOT NULL,
  price_per_child_per_leg DOUBLE PRECISION NOT NULL,
  total_price DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL DEFAULT 'awaiting' CHECK (status IN ('awaiting','accepted','transferred','declined','completed','unattended','cancelled','closed')),
  assigned_driver_id BIGINT REFERENCES users(id),
  closes_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_trips_parent_date ON trips(parent_id, service_date);
CREATE INDEX IF NOT EXISTS idx_trips_driver_date_status ON trips(assigned_driver_id, service_date, status);
CREATE INDEX IF NOT EXISTS idx_trips_school_date ON trips(school_id, service_date);
CREATE INDEX IF NOT EXISTS idx_trips_open_status ON trips(status);

CREATE TABLE IF NOT EXISTS trip_children (
  trip_id BIGINT NOT NULL REFERENCES trips(id),
  child_id BIGINT NOT NULL REFERENCES children(id),
  PRIMARY KEY(trip_id, child_id)
);
CREATE INDEX IF NOT EXISTS idx_trip_children_child ON trip_children(child_id);

CREATE TABLE IF NOT EXISTS trip_legs (
  id BIGSERIAL PRIMARY KEY,
  trip_id BIGINT NOT NULL REFERENCES trips(id),
  direction TEXT NOT NULL CHECK (direction IN ('school','home')),
  pickup_time TEXT NOT NULL,
  pickup_address TEXT,
  pickup_eircode TEXT,
  destination_address TEXT,
  destination_eircode TEXT,
  assigned_driver_id BIGINT REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'awaiting' CHECK (status IN ('awaiting','accepted','declined','completed','unattended','cancelled')),
  updated_at BIGINT NOT NULL,
  UNIQUE(trip_id, direction)
);
CREATE INDEX IF NOT EXISTS idx_trip_legs_driver_status ON trip_legs(assigned_driver_id, status);
CREATE INDEX IF NOT EXISTS idx_trip_legs_status_trip ON trip_legs(status, trip_id);

CREATE TABLE IF NOT EXISTS fees (
  id BIGSERIAL PRIMARY KEY,
  trip_id BIGINT NOT NULL REFERENCES trips(id),
  trip_leg_id BIGINT NOT NULL REFERENCES trip_legs(id) UNIQUE,
  parent_id BIGINT NOT NULL REFERENCES users(id),
  child_id BIGINT NOT NULL REFERENCES children(id),
  driver_id BIGINT REFERENCES users(id),
  service_date TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('school','home')),
  amount DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_approval' CHECK (status IN ('awaiting_approval','due','part_paid','paid','void')),
  approved_at BIGINT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fees_parent_date ON fees(parent_id, service_date);
CREATE INDEX IF NOT EXISTS idx_fees_driver_status ON fees(driver_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_fees_child_date_direction_active
  ON fees(child_id, service_date, direction) WHERE status <> 'void';

CREATE TABLE IF NOT EXISTS trip_transfers (
  id BIGSERIAL PRIMARY KEY,
  trip_id BIGINT NOT NULL REFERENCES trips(id),
  from_driver_id BIGINT NOT NULL REFERENCES users(id),
  to_driver_id BIGINT REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('offered','accepted','declined','unavailable')),
  reason TEXT,
  created_at BIGINT NOT NULL,
  resolved_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_transfers_trip_status ON trip_transfers(trip_id, status);
CREATE INDEX IF NOT EXISTS idx_transfers_to_driver ON trip_transfers(to_driver_id, status);

CREATE TABLE IF NOT EXISTS payments (
  id BIGSERIAL PRIMARY KEY,
  trip_id BIGINT NOT NULL REFERENCES trips(id),
  fee_id BIGINT REFERENCES fees(id),
  child_id BIGINT REFERENCES children(id),
  parent_id BIGINT NOT NULL REFERENCES users(id),
  received_by_driver_id BIGINT NOT NULL REFERENCES users(id),
  amount DOUBLE PRECISION NOT NULL,
  received_at BIGINT NOT NULL,
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_payments_trip ON payments(trip_id);
CREATE INDEX IF NOT EXISTS idx_payments_fee ON payments(fee_id);
CREATE INDEX IF NOT EXISTS idx_payments_parent ON payments(parent_id, received_at);

CREATE TABLE IF NOT EXISTS notifications (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  trip_id BIGINT REFERENCES trips(id),
  channel TEXT NOT NULL DEFAULT 'in_app',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','delivered','read','failed')),
  created_at BIGINT NOT NULL,
  read_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_status ON notifications(user_id, status, created_at);

CREATE TABLE IF NOT EXISTS audit_events (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id BIGINT NOT NULL REFERENCES users(id),
  entity_type TEXT NOT NULL,
  entity_id BIGINT NOT NULL,
  action TEXT NOT NULL,
  details_json TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entity_type, entity_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_events(actor_user_id, created_at);

CREATE TABLE IF NOT EXISTS object_store (
  object_key TEXT PRIMARY KEY,
  body BYTEA NOT NULL,
  content_type TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  updated_at BIGINT NOT NULL
);

-- Keep status constraints current for databases created by earlier releases.
ALTER TABLE trips DROP CONSTRAINT IF EXISTS trips_status_check;
ALTER TABLE trips ADD CONSTRAINT trips_status_check
  CHECK (status IN ('awaiting','accepted','transferred','declined','completed','unattended','cancelled','closed'));
ALTER TABLE trip_legs DROP CONSTRAINT IF EXISTS trip_legs_status_check;
ALTER TABLE trip_legs ADD CONSTRAINT trip_legs_status_check
  CHECK (status IN ('awaiting','accepted','declined','completed','unattended','cancelled'));
