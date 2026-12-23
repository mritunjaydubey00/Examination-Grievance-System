create table if not exists public.grievance_code_sequences (
  semester_key text primary key,
  last_seq integer not null default 0 check (last_seq >= 0)
);

revoke all on table public.grievance_code_sequences
  from public, anon, authenticated;

insert into public.grievance_code_sequences (semester_key, last_seq)
select
  substring(grievance_code from 1 for 4),
  max(
    (ascii(substring(grievance_code from 5 for 1)) - 65) * 999
      + substring(grievance_code from 6 for 3)::integer
  )
from public.grievances
where grievance_code ~ '^(JJ|JD)[0-9]{2}[A-Z][0-9]{3}$'
group by substring(grievance_code from 1 for 4)
on conflict (semester_key) do update
set last_seq = greatest(
  public.grievance_code_sequences.last_seq,
  excluded.last_seq
);

alter table public.grievances
  drop constraint if exists grievances_grievance_code_format;

alter table public.grievances
  add constraint grievances_grievance_code_format
  check (
    grievance_code ~ '^[A-Z]{2}[0-9]{2}$'
    or grievance_code ~ '^(JJ|JD)[0-9]{2}[A-Z][0-9]{3}$'
  );

create or replace function public.assign_grievance_code()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  ist_now timestamp without time zone := now() at time zone 'Asia/Kolkata';
  v_semester_key text;
  v_seq_num integer;
  v_letter_index integer;
  v_num_part integer;
begin
  if tg_op = 'UPDATE' then
    if new.grievance_code is distinct from old.grievance_code then
      raise exception 'Grievance codes cannot be changed';
    end if;
    return new;
  end if;

  v_semester_key :=
    case
      when extract(month from ist_now) between 1 and 6 then 'JJ'
      else 'JD'
    end || to_char(ist_now, 'YY');

  insert into public.grievance_code_sequences (semester_key, last_seq)
  values (v_semester_key, 1)
  on conflict (semester_key) do update
    set last_seq = public.grievance_code_sequences.last_seq + 1
  returning last_seq into v_seq_num;

  if v_seq_num > 26 * 999 then
    raise exception 'No grievance codes remain for semester %', v_semester_key;
  end if;

  v_letter_index := (v_seq_num - 1) / 999;
  v_num_part := ((v_seq_num - 1) % 999) + 1;
  new.grievance_code :=
    v_semester_key
      || chr(65 + v_letter_index)
      || lpad(v_num_part::text, 3, '0');
  return new;
end
$$;

notify pgrst, 'reload schema';
