begin;

create or replace function public.exgrev_role()
returns text
language sql
stable
as $$
  with role_claim as (
    select lower(
      regexp_replace(
        regexp_replace(
          trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')),
          '[_-]+',
          ' ',
          'g'
        ),
        '[[:space:]]+',
        ' ',
        'g'
      )
    ) as role
  )
  select case
    when public.exgrev_student_user_id() is not null then 'student'
    when role_claim.role in ('examination cell', 'exam cell', 'admin', 'exam cell admin')
      then 'examination cell'
    when role_claim.role in ('teaching staff', 'teaching', 'faculty')
      then 'teaching staff'
    else ''
  end
  from role_claim
$$;

create or replace function public.exgrev_user_id()
returns text
language sql
stable
as $$
  with role_claim as (
    select lower(
      regexp_replace(
        regexp_replace(
          trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')),
          '[_-]+',
          ' ',
          'g'
        ),
        '[[:space:]]+',
        ' ',
        'g'
      )
    ) as role
  )
  select coalesce(
    public.exgrev_student_user_id(),
    nullif(auth.jwt() -> 'app_metadata' ->> 'user_id', ''),
    case
      when role_claim.role in (
        'teaching staff',
        'teaching',
        'faculty',
        'examination cell',
        'exam cell',
        'admin',
        'exam cell admin'
      )
      then lower(trim(auth.jwt() ->> 'email'))
    end
  )
  from role_claim
$$;

notify pgrst, 'reload schema';

commit;
