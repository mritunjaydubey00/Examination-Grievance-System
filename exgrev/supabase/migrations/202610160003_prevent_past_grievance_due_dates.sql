create or replace function public.prevent_past_grievance_due_date()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  -- Only validate on INSERT or when due_date is distinctly different from old.due_date
  if new.due_date is not null and new.due_date < current_date then
    -- Skip validation on UPDATE if due_date hasn't changed
    if tg_op = 'UPDATE' and new.due_date is distinct from old.due_date then
      raise exception 'Due date cannot be in the past';
    end if;
  elsif tg_op = 'INSERT' and new.due_date is not null and new.due_date < current_date then
    raise exception 'Due date cannot be in the past';
  end if;

  return new;
end $$;

drop trigger if exists grievances_prevent_past_due_date on public.grievances;

create trigger grievances_prevent_past_due_date
before insert or update of due_date on public.grievances
for each row
execute function public.prevent_past_grievance_due_date();
