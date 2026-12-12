-- Standalone migration script for hirescore isolated tables.
-- Safe to run on a shared Supabase Postgres instance alongside other projects.
-- Configure Vercel env vars: SUPABASE_URL, SUPABASE_API_KEY, HIRESCORE_SERVER_DB_SECRET

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS hirescore_internal;
REVOKE ALL ON SCHEMA hirescore_internal FROM PUBLIC;
GRANT USAGE ON SCHEMA hirescore_internal TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS hirescore_internal.app_config (
  key text PRIMARY KEY,
  secret_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE hirescore_internal.app_config FROM PUBLIC, anon, authenticated;
ALTER TABLE hirescore_internal.app_config ENABLE ROW LEVEL SECURITY;

-- Register SHA-256 of HIRESCORE_SERVER_DB_SECRET:
-- INSERT INTO hirescore_internal.app_config (key, secret_hash)
-- VALUES ('server_secret', '<SHA256_OF_HIRESCORE_SERVER_DB_SECRET>')
-- ON CONFLICT (key) DO UPDATE SET secret_hash = EXCLUDED.secret_hash, updated_at = now();

CREATE OR REPLACE FUNCTION hirescore_internal.verify_server_secret()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  provided text;
  expected_hash text;
BEGIN
  provided := coalesce(current_setting('request.headers', true)::jsonb ->> 'x-hirescore-server-secret', '');
  IF provided = '' THEN
    RETURN false;
  END IF;
  SELECT secret_hash INTO expected_hash
  FROM hirescore_internal.app_config
  WHERE key = 'server_secret'
  LIMIT 1;
  IF expected_hash IS NULL THEN
    RETURN false;
  END IF;
  RETURN encode(extensions.digest(convert_to(provided, 'UTF8'), 'sha256'), 'hex') = expected_hash;
END;
$$;

REVOKE ALL ON FUNCTION hirescore_internal.verify_server_secret() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hirescore_internal.verify_server_secret() TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.hirescore_workspaces (
  id text PRIMARY KEY,
  version int NOT NULL DEFAULT 1,
  locale text NOT NULL DEFAULT 'en',
  blind_mode boolean NOT NULL DEFAULT false,
  selected_role_id text NOT NULL,
  policy jsonb NOT NULL,
  metrics jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hirescore_roles (
  workspace_id text NOT NULL REFERENCES public.hirescore_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  title text NOT NULL,
  title_ro text NOT NULL,
  department text NOT NULL,
  location text NOT NULL,
  jd_text text NOT NULL,
  criteria jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'active',
  sort_order int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.hirescore_candidates (
  workspace_id text NOT NULL REFERENCES public.hirescore_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  role_id text NOT NULL,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  file_name text NOT NULL,
  detected_language text NOT NULL DEFAULT 'en',
  raw_cv_text text NOT NULL,
  years_experience numeric(4, 1) NOT NULL DEFAULT 0,
  weighted_score numeric(5, 2) NOT NULL DEFAULT 0,
  must_have_passed boolean NOT NULL DEFAULT false,
  status text NOT NULL,
  decision text NOT NULL DEFAULT 'pending',
  decision_note text NOT NULL DEFAULT '',
  decided_by text,
  decided_at text,
  criterion_results jsonb NOT NULL DEFAULT '[]'::jsonb,
  interview_questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  engine_used text NOT NULL DEFAULT 'deterministic-fallback',
  screened_at text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.hirescore_interviewers (
  workspace_id text NOT NULL REFERENCES public.hirescore_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  full_name text NOT NULL,
  role_title text NOT NULL,
  role_title_ro text NOT NULL,
  email text NOT NULL,
  busy_intervals jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.hirescore_interviews (
  workspace_id text NOT NULL REFERENCES public.hirescore_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  candidate_id text NOT NULL,
  role_id text NOT NULL,
  interviewer_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  start_iso text NOT NULL,
  end_iso text NOT NULL,
  duration_minutes int NOT NULL DEFAULT 60,
  meeting_link text NOT NULL DEFAULT '',
  scorecard_notes text NOT NULL DEFAULT '',
  ratings jsonb NOT NULL DEFAULT '{}'::jsonb,
  recommendation text NOT NULL DEFAULT 'pending',
  status text NOT NULL DEFAULT 'scheduled',
  created_at text NOT NULL,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.hirescore_audit_log (
  workspace_id text NOT NULL REFERENCES public.hirescore_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  timestamp text NOT NULL,
  actor text NOT NULL,
  actor_name text NOT NULL,
  workflow text NOT NULL,
  summary_en text NOT NULL,
  summary_ro text NOT NULL,
  minutes_saved int NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.hirescore_outbox (
  workspace_id text NOT NULL REFERENCES public.hirescore_workspaces(id) ON DELETE CASCADE,
  id text NOT NULL,
  timestamp text NOT NULL,
  channel text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  subject_ro text,
  body_preview text NOT NULL,
  body_preview_ro text,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  delivery_status text NOT NULL,
  workflow text NOT NULL,
  PRIMARY KEY (workspace_id, id)
);

CREATE TABLE IF NOT EXISTS public.hirescore_rate_limits (
  key text PRIMARY KEY,
  window_hits bigint[] NOT NULL DEFAULT '{}'::bigint[],
  day_key text NOT NULL,
  day_count int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable Row-Level Security with server-secret gate
ALTER TABLE public.hirescore_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hirescore_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hirescore_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hirescore_interviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hirescore_interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hirescore_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hirescore_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hirescore_rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS hirescore_workspaces_policy ON public.hirescore_workspaces;
CREATE POLICY hirescore_workspaces_policy ON public.hirescore_workspaces
  FOR ALL USING (hirescore_internal.verify_server_secret())
  WITH CHECK (hirescore_internal.verify_server_secret());

DROP POLICY IF EXISTS hirescore_roles_policy ON public.hirescore_roles;
CREATE POLICY hirescore_roles_policy ON public.hirescore_roles
  FOR ALL USING (hirescore_internal.verify_server_secret())
  WITH CHECK (hirescore_internal.verify_server_secret());

DROP POLICY IF EXISTS hirescore_candidates_policy ON public.hirescore_candidates;
CREATE POLICY hirescore_candidates_policy ON public.hirescore_candidates
  FOR ALL USING (hirescore_internal.verify_server_secret())
  WITH CHECK (hirescore_internal.verify_server_secret());

DROP POLICY IF EXISTS hirescore_interviewers_policy ON public.hirescore_interviewers;
CREATE POLICY hirescore_interviewers_policy ON public.hirescore_interviewers
  FOR ALL USING (hirescore_internal.verify_server_secret())
  WITH CHECK (hirescore_internal.verify_server_secret());

DROP POLICY IF EXISTS hirescore_interviews_policy ON public.hirescore_interviews;
CREATE POLICY hirescore_interviews_policy ON public.hirescore_interviews
  FOR ALL USING (hirescore_internal.verify_server_secret())
  WITH CHECK (hirescore_internal.verify_server_secret());

DROP POLICY IF EXISTS hirescore_audit_log_policy ON public.hirescore_audit_log;
CREATE POLICY hirescore_audit_log_policy ON public.hirescore_audit_log
  FOR ALL USING (hirescore_internal.verify_server_secret())
  WITH CHECK (hirescore_internal.verify_server_secret());

DROP POLICY IF EXISTS hirescore_outbox_policy ON public.hirescore_outbox;
CREATE POLICY hirescore_outbox_policy ON public.hirescore_outbox
  FOR ALL USING (hirescore_internal.verify_server_secret())
  WITH CHECK (hirescore_internal.verify_server_secret());

DROP POLICY IF EXISTS hirescore_rate_limits_policy ON public.hirescore_rate_limits;
CREATE POLICY hirescore_rate_limits_policy ON public.hirescore_rate_limits
  FOR ALL USING (hirescore_internal.verify_server_secret())
  WITH CHECK (hirescore_internal.verify_server_secret());
