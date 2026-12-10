-- IRS-HVUT Form 2290 PostgreSQL Schema for Supabase
-- Run this script once in the Supabase Dashboard -> SQL Editor

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  metadata_json TEXT
);

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,
  ein TEXT NOT NULL,
  legal_name TEXT NOT NULL,
  name_control TEXT NOT NULL,
  dba TEXT,
  address_line1 TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  zip TEXT NOT NULL,
  signing_authority_name TEXT NOT NULL,
  signing_authority_title TEXT NOT NULL,
  phone TEXT NOT NULL,
  metadata_json TEXT
);

CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  vin TEXT NOT NULL,
  unit_number TEXT,
  default_weight_category TEXT NOT NULL,
  is_logging INTEGER NOT NULL DEFAULT 0,
  is_agricultural INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  metadata_json TEXT
);

CREATE TABLE IF NOT EXISTS filings (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  form_type TEXT NOT NULL,
  tax_year TEXT NOT NULL,
  first_used_month INTEGER NOT NULL,
  address_change INTEGER NOT NULL DEFAULT 0,
  final_return INTEGER NOT NULL DEFAULT 0,
  amended_reason TEXT,
  status TEXT NOT NULL,
  irs_submission_id TEXT,
  mef_xml TEXT,
  rejection_code TEXT,
  rejection_message TEXT,
  pin_signature TEXT,
  total_tax_due DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_credits DOUBLE PRECISION NOT NULL DEFAULT 0,
  net_tax_due DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  submitted_at TEXT,
  accepted_at TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  filing_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  attachment_url TEXT,
  created_at TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_role TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS simulator_config (
  id INTEGER PRIMARY KEY,
  mode TEXT NOT NULL,
  simulated_delay_ms INTEGER NOT NULL,
  forced_reject_code TEXT NOT NULL,
  efin TEXT NOT NULL,
  etin TEXT NOT NULL,
  software_id TEXT NOT NULL
);

-- Create private Storage bucket for Form 2290, Schedule 1, and Form 8453-EX PDFs
INSERT INTO storage.buckets (id, name, public)
VALUES ('irs-hvut-documents', 'irs-hvut-documents', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('hvut-documents', 'hvut-documents', false)
ON CONFLICT (id) DO NOTHING;

-- Ensure server-side service_role key has full access to all public tables
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
