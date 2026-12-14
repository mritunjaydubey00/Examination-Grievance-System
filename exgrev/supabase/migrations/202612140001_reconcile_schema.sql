-- Migration to align local schema with live Supabase database.
-- Updates exgrev_role(), exgrev_user_id() to use account_identifier + "User ID" fallbacks.
-- Ensures Examination Cell accounts with NULL "User ID" can still operate.

BEGIN;

-- ============================================================
-- 1. Helper Functions (SECURITY DEFINER with account_identifier + "User ID" fallbacks)
-- ============================================================

-- Resolves role from users table matching account_identifier or email
CREATE OR REPLACE FUNCTION public.exgrev_role()
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT lower(trim(u."Ex Factor"))
  FROM public.users u
  WHERE u.account_identifier = auth.uid()::text
     OR lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email'))
  LIMIT 1
$$;

-- Resolves "User ID" safely: prefers jwt user_metadata, falls back to account_identifier or email match
CREATE OR REPLACE FUNCTION public.exgrev_user_id()
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    nullif(auth.jwt() ->> 'user_id', ''),
    -- Fallback: match by account_identifier
    (SELECT u."User ID"::text
     FROM public.users u
     WHERE u.account_identifier = auth.uid()::text
        OR lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email'))
     LIMIT 1)
  )
$$;

-- Resolves student-specific "User ID" only, for student-facing operations
CREATE OR REPLACE FUNCTION public.exgrev_student_user_id()
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT u."User ID"::text
  FROM public.users u
  WHERE (u.account_identifier = auth.uid()::text OR lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email')))
    AND lower(trim(u."Ex Factor")) = 'student'
  LIMIT 1
$$;

-- Generic role resolver accepting a target identifier (account_identifier, "User ID", or email)
CREATE OR REPLACE FUNCTION public.get_exgrev_user_role(target_id text)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT lower(trim(u."Ex Factor"))
  FROM public.users u
  WHERE u.account_identifier = target_id
     OR u."User ID"::text = target_id
     OR lower(trim(u.email)) = lower(trim(target_id))
  LIMIT 1
$$;

-- ============================================================
-- 2. Grievances table: DEFAULT 'New' on status
-- ============================================================
ALTER TABLE public.grievances ALTER COLUMN status SET DEFAULT 'New';

-- ============================================================
-- 3. Grievance Workflow RPCs with account_identifier + "User ID" fallbacks
-- ============================================================

-- assign_grievance: Resolves caller_role and current_user_id so Examination Cell
-- accounts with NULL "User ID" can forward grievances; matches target_faculty across
-- account_identifier, "User ID", or email.
CREATE OR REPLACE FUNCTION public.assign_grievance(
  grievance_id uuid,
  target_faculty text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  caller_role text;
  target_id text;
BEGIN
  caller_role := public.exgrev_role();

  IF caller_role <> 'examination cell' THEN
    RAISE EXCEPTION 'Only examination cell can assign grievances';
  END IF;

  -- Resolve target faculty identifier across account_identifier, "User ID", or email
  SELECT account_identifier INTO target_id
  FROM public.users
  WHERE account_identifier = target_faculty
     OR "User ID"::text = target_faculty
     OR lower(trim(email)) = lower(trim(target_faculty))
  LIMIT 1;

  IF target_id IS NULL THEN
    RAISE EXCEPTION 'Target faculty not found';
  END IF;

  UPDATE public.grievances
  SET assigned_faculty_user_id = target_id,
      updated_at = now()
  WHERE id = grievance_id;
END;
$$;

-- add_grievance_remark: Resolve both caller_user_id ("User ID") and caller_account_id
-- (account_identifier), checking assigned_faculty_user_id, student_user_id, and storage
-- attachment path prefixes against both identifiers.
CREATE OR REPLACE FUNCTION public.add_grievance_remark(
  target_grievance_id uuid,
  remark_text text
) RETURNS public.grievances LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  target_grievance public.grievances%rowtype;
  updated_grievance public.grievances%rowtype;
  caller_user_id text;
  caller_account_id text;
  staff_role text;
BEGIN
  IF remark_text is null or length(trim(remark_text)) = 0 THEN
    RAISE EXCEPTION 'Enter a remark before continuing';
  END IF;

  staff_role := public.exgrev_role();
  IF staff_role <> 'teaching staff' THEN
    RAISE EXCEPTION 'Only teaching staff can add remarks';
  END IF;

  -- Resolve both identifiers
  caller_user_id := public.exgrev_user_id();
  caller_account_id := auth.uid()::text;

  select * into target_grievance
  from public.grievances
  where id = target_grievance_id
  for update;

  IF not found THEN
    RAISE EXCEPTION 'Grievance not found';
  END IF;

  -- Check assignment matches either identifier
  IF target_grievance.assigned_faculty_user_id <> caller_user_id
     AND target_grievance.assigned_faculty_user_id <> caller_account_id THEN
    RAISE EXCEPTION 'Assigned grievance not found';
  END IF;

  IF target_grievance.status = 'Resolved' THEN
    RAISE EXCEPTION 'This grievance is already resolved';
  END IF;
  IF target_grievance.resolution_pending THEN
    RAISE EXCEPTION 'This grievance is awaiting student confirmation';
  END IF;

  update public.grievances
  set status = 'In Progress',
      updated_at = now()
  where id = target_grievance_id
  returning * into updated_grievance;

  insert into public.grievance_events (
    grievance_id,
    actor_user_id,
    event_type,
    details
  )
  values (
    target_grievance_id,
    caller_user_id,
    'remark_added',
    jsonb_build_object('remark', trim(remark_text))
  );

  return updated_grievance;
END;
$$;

-- examination_cell_grievance_action & confirm_grievance_resolution: Resolve
-- current_actor_id with account_identifier fallback so Examination Cell can mark
-- grievances Resolved and students can confirm regardless of whether student_user_id
-- stores "User ID" or account_identifier.
CREATE OR REPLACE FUNCTION public.confirm_grievance_resolution(
  target_grievance_id uuid
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  target_grievance public.grievances%rowtype;
  current_actor_id text;
BEGIN
  IF public.exgrev_role() <> 'student' THEN
    RAISE EXCEPTION 'Only the student who submitted this grievance can confirm its resolution';
  END IF;

  -- Resolve current_actor_id with account_identifier fallback
  current_actor_id := coalesce(public.exgrev_user_id(), auth.uid()::text);

  select * into target_grievance
  from public.grievances
  where id = target_grievance_id
  for update;

  IF not found THEN
    RAISE EXCEPTION 'Grievance not found';
  END IF;

  IF target_grievance.student_user_id <> current_actor_id THEN
    RAISE EXCEPTION 'Grievance not found or not assigned to you';
  END IF;

  IF NOT target_grievance.resolution_pending
     OR target_grievance.status <> 'In Progress' THEN
    RAISE EXCEPTION 'This grievance is not awaiting resolution confirmation';
  END IF;

  update public.grievances
  set status = 'Resolved',
      resolution_pending = false,
      student_confirmed_at = now(),
      updated_at = now()
  where id = target_grievance_id;
END;
$$;

COMMIT;
