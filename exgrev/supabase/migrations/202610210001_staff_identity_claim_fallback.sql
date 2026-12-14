create or replace function public.exgrev_role()
returns text
language sql
stable
as $$
  select case
    when lower(trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')))
      in ('examination cell', 'exam cell', 'admin', 'exam cell admin')
    then 'examination cell'
    when lower(trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')))
      in ('teaching staff', 'teaching', 'faculty')
    then 'teaching staff'
    when lower(trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', ''))) = 'student'
    then 'student'
    else ''
  end
$$;

create or replace function public.exgrev_user_id()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(auth.jwt() -> 'app_metadata' ->> 'user_id', ''),
    case
      when lower(trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')))
        in ('teaching staff', 'examination cell')
      then lower(trim(auth.jwt() ->> 'email'))
    end
  )
$$;

create or replace function public.exgrev_student_user_id()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(auth.jwt() -> 'app_metadata' ->> 'user_id', ''),
    case
      when lower(trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')))
        in ('teaching staff', 'examination cell')
      then lower(trim(auth.jwt() ->> 'email'))
    end,
    -- Fallback: match against public.users account_identifier or "User ID"
    (select u."User ID"::text
     from public.users u
     where (u.account_identifier = auth.uid()::text or lower(trim(u.email)) = lower(trim(auth.jwt() ->> 'email')))
       and lower(trim(u."Ex Factor")) = 'student'
     limit 1)
  )
$$;
