begin;

create or replace function public.exgrev_staff_identity()
returns table (staff_role text, staff_user_id text)
language sql
stable
security definer
set search_path = ''
as $$
  with matching_user as (
    select
      user_row.account_identifier,
      lower(
        regexp_replace(
          regexp_replace(
            trim(coalesce(user_row."Ex Factor", '')),
            '[_-]+',
            ' ',
            'g'
          ),
          '[[:space:]]+',
          ' ',
          'g'
        )
      ) as role
    from public.users as user_row
    where lower(trim(user_row.email)) =
      lower(trim(coalesce(auth.jwt() ->> 'email', '')))
  )
  select
    case
      when role in ('examination cell', 'exam cell', 'admin', 'exam cell admin')
        then 'examination cell'
      when role in ('teaching staff', 'teaching', 'faculty')
        then 'teaching staff'
    end,
    account_identifier
  from matching_user
  where role in (
    'examination cell',
    'exam cell',
    'admin',
    'exam cell admin',
    'teaching staff',
    'teaching',
    'faculty'
  )
  limit 1
$$;

revoke all on function public.exgrev_staff_identity()
  from public, anon, authenticated;
grant execute on function public.exgrev_staff_identity()
  to authenticated;

create or replace function public.exgrev_role()
returns text
language sql
stable
as $$
  select case
    when public.exgrev_student_user_id() is not null then 'student'
    else coalesce(
      (select staff_role from public.exgrev_staff_identity()),
      ''
    )
  end
$$;

create or replace function public.exgrev_user_id()
returns text
language sql
stable
as $$
  select coalesce(
    public.exgrev_student_user_id(),
    (select staff_user_id from public.exgrev_staff_identity())
  )
$$;

notify pgrst, 'reload schema';

commit;
