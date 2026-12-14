begin;

create or replace function public.record_grievance_submission()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  current_user_id text;
  recipients text[];
begin
  -- Resolve current_user_id using exgrev_user_id() which handles both
  -- "User ID" and account_identifier.
  current_user_id := public.exgrev_user_id();
  if public.exgrev_role() is distinct from 'student'
    or current_user_id is distinct from new.student_user_id then
    raise exception 'Students may only submit grievances for their own account';
  end if;

  select coalesce(array_agg(user_row.account_identifier), '{}'::text[])
  into recipients
  from public.users as user_row
  where lower(regexp_replace(trim(coalesce(user_row."Ex Factor", '')), '[_-]+', ' ', 'g'))
    in ('examination cell', 'exam cell', 'admin', 'exam cell admin');

  perform public.record_grievance_event(
    new.id,
    current_user_id,
    'submitted',
    jsonb_build_object('status', new.status),
    recipients
  );
  return new;
end;
$$;

commit;
