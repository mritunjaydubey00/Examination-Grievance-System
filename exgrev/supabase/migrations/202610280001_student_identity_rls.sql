begin;

-- exgrev_student_user_id(): Resolves "User ID" safely matching account_identifier or email,
-- only for student accounts. Falls back to matching against public.users when jwt user_metadata
-- is missing (e.g., Examination Cell accounts with NULL "User ID").
create or replace function public.exgrev_student_user_id()
returns text
language sql
stable
as $$
  select coalesce(
    -- First try: match by jwt email to public.users."User ID"
    (select u."User ID"::text
     from public.users u
     where lower(trim(u.email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
       and lower(trim(coalesce(u."Ex Factor", ''))) = 'student'
     limit 1),
    -- Fallback 2: match by account_identifier
    (select u."User ID"::text
     from public.users u
     where u.account_identifier = auth.uid()::text
       and lower(trim(coalesce(u."Ex Factor", ''))) = 'student'
     limit 1),
    -- Fallback 3: match by email in users table
    (select u."User ID"::text
     from public.users u
     where lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email'))
       and lower(trim(coalesce(u."Ex Factor", ''))) = 'student'
     limit 1)
  )
$$;

revoke all on function public.exgrev_student_user_id() from public, anon;
grant execute on function public.exgrev_student_user_id() to authenticated;

-- exgrev_role(): Now uses exgrev_student_user_id() for student detection,
-- then falls back to jwt app_metadata role for examination cell / teaching staff
create or replace function public.exgrev_role()
returns text
language sql
stable
as $$
  select case
    when public.exgrev_student_user_id() is not null then 'student'
    when lower(trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')))
      in ('examination cell', 'exam cell', 'admin', 'exam cell admin')
    then 'examination cell'
    when lower(trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')))
      in ('teaching staff', 'teaching', 'faculty')
    then 'teaching staff'
    else ''
  end
$$;

create or replace function public.exgrev_user_id()
returns text
language sql
stable
as $$
  select coalesce(
    public.exgrev_student_user_id(),
    nullif(auth.jwt() -> 'app_metadata' ->> 'user_id', ''),
    case
      when lower(trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')))
        in ('teaching staff', 'examination cell')
      then lower(trim(auth.jwt() ->> 'email'))
    end
  )
$$;

-- Students may only submit grievances for their own account
-- Updated to use exgrev_user_id() which has account_identifier fallback
drop policy if exists "students submit own grievances" on public.grievances;
create policy "students submit own grievances"
  on public.grievances for insert to authenticated
  with check (
    student_user_id = public.exgrev_user_id()
    and public.exgrev_role() = 'student'
  );

-- Students may only submit grievances for their own account (submission function)
drop policy if exists "student uploads own grievance files" on storage.objects;
create policy "student uploads own grievance files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'grievance-documents'
    and (storage.foldername(name))[1] = public.exgrev_user_id()
    and public.exgrev_role() = 'student'
  );

commit;
