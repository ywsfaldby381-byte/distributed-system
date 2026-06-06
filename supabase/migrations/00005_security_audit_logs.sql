-- =============================================================================
-- Migration: 00005_security_audit_logs.sql
--
-- DISTRIBUTED SYSTEMS REQUIREMENT 9: SECURITY — Mitigating Tampering
-- ─────────────────────────────────────────────────────────────────────────────
-- This migration creates an immutable audit log table to detect and deter
-- TAMPERING attacks. In distributed systems, an audit trail provides
-- non-repudiation: every security-relevant action is recorded with who did
-- what, when, and from where, making retrospective attack analysis possible.
--
-- Attack Surface Mitigated:
--   • TAMPERING (Lecture 9, Slide 31–32) — without an audit log, an attacker
--     who gains write access could modify data undetected. The audit log
--     creates an append-only trail that even legitimate users cannot alter.
--   • MASQUERADING (Lecture 9, Slide 42–43) — failed authentication attempts
--     are logged, enabling detection of password-guessing or secret-key attacks.
--
-- RLS Strategy:
--   • INSERT only for authenticated users (any authenticated user can log).
--   • SELECT only via service_role (admin) — not exposed to public clients.
-- =============================================================================

-- ── 1. SECURITY AUDIT LOGS TABLE ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.security_audit_logs (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  action      TEXT        NOT NULL,
  ip_address  TEXT,
  status      TEXT        NOT NULL DEFAULT 'attempt',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for efficient chronological queries
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.security_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id
  ON public.security_audit_logs (user_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
  ON public.security_audit_logs (action);

-- ── 2. ROW LEVEL SECURITY ─────────────────────────────────────────────────────
ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

-- Authenticated users can INSERT log entries (append-only)
DROP POLICY IF EXISTS "auth_can_insert_audit_logs" ON public.security_audit_logs;
CREATE POLICY "auth_can_insert_audit_logs"
  ON public.security_audit_logs FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

-- Only service_role (admins / server-side) can SELECT
DROP POLICY IF EXISTS "service_can_select_audit_logs" ON public.security_audit_logs;
CREATE POLICY "service_can_select_audit_logs"
  ON public.security_audit_logs FOR SELECT
  USING (auth.role() = 'service_role');
