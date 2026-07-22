-- ============================================================================
-- Habari database schema (SQLite)
-- Each table maps to the data model in the developer spec, section 12.
-- "IF NOT EXISTS" means running this repeatedly is safe.
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  phone         TEXT,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL,               -- attendee | organizer | admin | gate_staff
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizers (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL,
  org_name       TEXT,
  contact        TEXT,
  status         TEXT NOT NULL DEFAULT 'Pending',  -- Pending | Approved | Suspended
  bank_name      TEXT,
  account_number TEXT,
  recipient_code TEXT,                              -- Paystack transfer recipient (mocked)
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id             TEXT PRIMARY KEY,
  organizer_id   TEXT NOT NULL,
  title          TEXT NOT NULL,
  category       TEXT,
  description    TEXT,
  venue          TEXT,
  city           TEXT,
  date           TEXT,
  start_time     TEXT,
  end_time       TEXT,
  banner         TEXT,
  status         TEXT NOT NULL DEFAULT 'Pending Approval',
  event_qr_token TEXT,                              -- unique per event (spec 3.4)
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ticket_types (
  id          TEXT PRIMARY KEY,
  event_id    TEXT NOT NULL,
  name        TEXT NOT NULL,
  price       INTEGER NOT NULL,   -- whole Ghana Cedis
  quantity    INTEGER NOT NULL,
  sold        INTEGER NOT NULL DEFAULT 0,
  description TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  id             TEXT PRIMARY KEY,
  reference      TEXT NOT NULL UNIQUE,
  event_id       TEXT NOT NULL,
  buyer_name     TEXT,
  buyer_email    TEXT,
  buyer_phone    TEXT,
  amount         INTEGER,
  fees           INTEGER,
  payout         INTEGER,
  payment_status TEXT NOT NULL DEFAULT 'pending',   -- pending | paid | failed
  items          TEXT,                              -- JSON snapshot of line items
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tickets (
  id             TEXT PRIMARY KEY,
  order_id       TEXT NOT NULL,
  event_id       TEXT NOT NULL,
  ticket_type_id TEXT NOT NULL,
  qr_token       TEXT NOT NULL,                     -- HMAC-signed (spec 7)
  checked_in     INTEGER NOT NULL DEFAULT 0,        -- 0 = no, 1 = yes
  checked_in_at  TEXT,
  scanned_by     TEXT,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settlements (
  id           TEXT PRIMARY KEY,
  event_id     TEXT,
  organizer_id TEXT,
  gross        INTEGER,
  fees         INTEGER,
  payout       INTEGER,
  status       TEXT NOT NULL DEFAULT 'Pending',     -- Pending | Approved | Processing | Paid
  transfer_ref TEXT,
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gate_assignments (
  id                 TEXT PRIMARY KEY,
  event_id           TEXT NOT NULL,
  gate_staff_user_id TEXT NOT NULL,
  organizer_id       TEXT,
  created_at         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id        TEXT PRIMARY KEY,
  user_id   TEXT,
  action    TEXT NOT NULL,
  meta      TEXT,
  timestamp TEXT NOT NULL
);
