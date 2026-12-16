begin;

create table if not exists public.answer_keys (
  id uuid primary key default gen_random_uuid(),
  subject_code text not null,
  subject_name text not null,
  admission_year smallint not null,
  branch_code text not null,
  branch_name text not null,
  department text not null,
  semester text not null,
  title text not null,
  drive_url text not null,
  is_published boolean not null default false,
  uploaded_by text not null references public.users(account_identifier),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint answer_keys_subject_code_check
    check (length(btrim(subject_code)) between 1 and 50),
  constraint answer_keys_subject_name_check
    check (length(btrim(subject_name)) between 1 and 200),
  constraint answer_keys_admission_year_check
    check (admission_year between 2000 and 2100),
  constraint answer_keys_branch_code_check
    check (branch_code in (
      'CB', 'CC', 'CD', 'CE', 'CG', 'CH', 'CS', 'EC', 'EE', 'EI',
      'ET', 'IT', 'AI', 'AM', 'AD', 'AR', 'MC', 'ME', 'IO', 'PE'
    )),
  constraint answer_keys_branch_name_check
    check (length(btrim(branch_name)) between 1 and 200),
  constraint answer_keys_department_check
    check (department in (
      'School of Civil Engineering',
      'School of Mechanical Engineering',
      'School of Electrical Engineering',
      'Department of Computer Science & Engineering',
      'School of Information Technology',
      'School of Electronics & Communication Engineering',
      'Centre for Artificial Intelligence',
      'Department of Internet of Things(EE)',
      'Centre for Computer Science and Technology',
      'School of Engineering Mathematics & Computing',
      'School of Chemical Engineering'
    )),
  constraint answer_keys_department_branch_check
    check (
      (branch_code = 'CB' and department = 'Department of Computer Science & Engineering')
      or (branch_code = 'CC' and department = 'Centre for Computer Science and Technology')
      or (branch_code in ('CD', 'CG', 'CS') and department = 'Department of Computer Science & Engineering')
      or (branch_code = 'CE' and department = 'School of Civil Engineering')
      or (branch_code = 'CH' and department = 'School of Chemical Engineering')
      or (branch_code in ('EC', 'EI', 'ET') and department = 'School of Electronics & Communication Engineering')
      or (branch_code = 'EE' and department = 'School of Electrical Engineering')
      or (branch_code = 'IT' and department = 'School of Information Technology')
      or (branch_code in ('AI', 'AM', 'AD', 'AR') and department = 'Centre for Artificial Intelligence')
      or (branch_code = 'MC' and department = 'School of Engineering Mathematics & Computing')
      or (branch_code = 'ME' and department = 'School of Mechanical Engineering')
      or (branch_code in ('IO', 'PE') and department = 'Department of Internet of Things(EE)')
    ),
  constraint answer_keys_semester_check
    check (length(btrim(semester)) between 1 and 30),
  constraint answer_keys_title_check
    check (length(btrim(title)) between 1 and 200),
  constraint answer_keys_drive_url_check
    check (drive_url ~* '^https?://(drive[.]google[.]com|docs[.]google[.]com)(/|[?#]|$)'),
  constraint answer_keys_unique_subject_cohort
    unique (subject_code, admission_year, branch_code, semester)
);

alter table public.answer_keys
  add column if not exists department text;

do $$
begin
  if exists (
    select 1
    from public.answer_keys
    where department is null
  ) then
    raise exception
      'answer_keys contains rows without a department; backfill those rows before applying the answer-key migration';
  end if;

  if exists (
    select 1
    from public.answer_keys
    where branch_code not in (
      'CB', 'CC', 'CD', 'CE', 'CG', 'CH', 'CS', 'EC', 'EE', 'EI',
      'ET', 'IT', 'AI', 'AM', 'AD', 'AR', 'MC', 'ME', 'IO', 'PE'
    )
      or not (
        (branch_code = 'CB' and department = 'Department of Computer Science & Engineering')
        or (branch_code = 'CC' and department = 'Centre for Computer Science and Technology')
        or (branch_code in ('CD', 'CG', 'CS') and department = 'Department of Computer Science & Engineering')
        or (branch_code = 'CE' and department = 'School of Civil Engineering')
        or (branch_code = 'CH' and department = 'School of Chemical Engineering')
        or (branch_code in ('EC', 'EI', 'ET') and department = 'School of Electronics & Communication Engineering')
        or (branch_code = 'EE' and department = 'School of Electrical Engineering')
        or (branch_code = 'IT' and department = 'School of Information Technology')
        or (branch_code in ('AI', 'AM', 'AD', 'AR') and department = 'Centre for Artificial Intelligence')
        or (branch_code = 'MC' and department = 'School of Engineering Mathematics & Computing')
        or (branch_code = 'ME' and department = 'School of Mechanical Engineering')
        or (branch_code in ('IO', 'PE') and department = 'Department of Internet of Things(EE)')
      )
      or drive_url !~* '^https?://(drive[.]google[.]com|docs[.]google[.]com)(/|[?#]|$)'
  ) then
    raise exception
      'existing answer_keys rows do not match the canonical department/branch mapping or Google Drive URL rules; review them before applying this migration';
  end if;
end
$$;

alter table public.answer_keys
  alter column department set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.answer_keys'::regclass
      and conname = 'answer_keys_branch_code_check'
  ) then
    execute $constraint$
      alter table public.answer_keys
      add constraint answer_keys_branch_code_check
      check (branch_code in (
        'CB', 'CC', 'CD', 'CE', 'CG', 'CH', 'CS', 'EC', 'EE', 'EI',
        'ET', 'IT', 'AI', 'AM', 'AD', 'AR', 'MC', 'ME', 'IO', 'PE'
      )) not valid
    $constraint$;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.answer_keys'::regclass
      and conname = 'answer_keys_department_check'
  ) then
    execute $constraint$
      alter table public.answer_keys
      add constraint answer_keys_department_check
      check (department in (
        'School of Civil Engineering',
        'School of Mechanical Engineering',
        'School of Electrical Engineering',
        'Department of Computer Science & Engineering',
        'School of Information Technology',
        'School of Electronics & Communication Engineering',
        'Centre for Artificial Intelligence',
        'Department of Internet of Things(EE)',
        'Centre for Computer Science and Technology',
        'School of Engineering Mathematics & Computing',
        'School of Chemical Engineering'
      )) not valid
    $constraint$;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.answer_keys'::regclass
      and conname = 'answer_keys_department_branch_check'
  ) then
    execute $constraint$
      alter table public.answer_keys
      add constraint answer_keys_department_branch_check
      check (
        (branch_code = 'CB' and department = 'Department of Computer Science & Engineering')
        or (branch_code = 'CC' and department = 'Centre for Computer Science and Technology')
        or (branch_code in ('CD', 'CG', 'CS') and department = 'Department of Computer Science & Engineering')
        or (branch_code = 'CE' and department = 'School of Civil Engineering')
        or (branch_code = 'CH' and department = 'School of Chemical Engineering')
        or (branch_code in ('EC', 'EI', 'ET') and department = 'School of Electronics & Communication Engineering')
        or (branch_code = 'EE' and department = 'School of Electrical Engineering')
        or (branch_code = 'IT' and department = 'School of Information Technology')
        or (branch_code in ('AI', 'AM', 'AD', 'AR') and department = 'Centre for Artificial Intelligence')
        or (branch_code = 'MC' and department = 'School of Engineering Mathematics & Computing')
        or (branch_code = 'ME' and department = 'School of Mechanical Engineering')
        or (branch_code in ('IO', 'PE') and department = 'Department of Internet of Things(EE)')
      ) not valid
    $constraint$;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.answer_keys'::regclass
      and conname = 'answer_keys_drive_url_check'
  ) then
    execute $constraint$
      alter table public.answer_keys
      add constraint answer_keys_drive_url_check
      check (drive_url ~* '^https?://(drive[.]google[.]com|docs[.]google[.]com)(/|[?#]|$)')
      not valid
    $constraint$;
  end if;
end
$$;

alter table public.answer_keys
  validate constraint answer_keys_branch_code_check,
  validate constraint answer_keys_department_check,
  validate constraint answer_keys_department_branch_check,
  validate constraint answer_keys_drive_url_check;

create index if not exists answer_keys_student_lookup_idx
  on public.answer_keys (admission_year, branch_code, is_published);

create or replace function public.answer_keys_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

drop trigger if exists answer_keys_touch_updated_at on public.answer_keys;
create trigger answer_keys_touch_updated_at
  before update on public.answer_keys
  for each row execute function public.answer_keys_touch_updated_at();

alter table public.answer_keys enable row level security;

do $$
declare
  existing_policy record;
  existing_column record;
begin
  for existing_policy in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'answer_keys'
  loop
    execute format('drop policy %I on public.answer_keys', existing_policy.policyname);
  end loop;

  for existing_column in
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'answer_keys'
  loop
    execute format(
      'revoke select (%1$I) on table public.answer_keys from public, anon, authenticated',
      existing_column.column_name
    );
    execute format(
      'revoke insert (%1$I) on table public.answer_keys from public, anon, authenticated',
      existing_column.column_name
    );
    execute format(
      'revoke update (%1$I) on table public.answer_keys from public, anon, authenticated',
      existing_column.column_name
    );
  end loop;
end
$$;

revoke all privileges on table public.answer_keys from public, anon, authenticated;

grant select, insert, update on table public.answer_keys to authenticated;

create or replace function public.answer_key_department_matches(
  target_department text
)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.exgrev_role() = 'teaching staff'
    and exists (
      select 1
      from public.users as teacher
      where teacher.account_identifier = public.exgrev_user_id()
        and lower(regexp_replace(trim(coalesce(teacher."Ex Factor", '')), '[_-]+', ' ', 'g'))
          in ('teaching staff', 'teaching', 'faculty')
        and (
          lower(trim(coalesce(teacher."Department", ''))) =
            lower(trim(target_department))
          or upper(trim(coalesce(
            nullif(trim(to_jsonb(teacher)->>'department_code'), ''),
            nullif(trim(teacher."Department"), ''),
            ''
          ))) = any (
            case btrim(target_department)
              when 'School of Civil Engineering' then array['CIV', 'CV']
              when 'School of Mechanical Engineering' then array['MECH']
              when 'School of Electrical Engineering' then array['ELE', 'EL']
              when 'Department of Computer Science & Engineering' then array['CSE']
              when 'School of Information Technology' then array['IT']
              when 'School of Electronics & Communication Engineering' then array['ECE']
              when 'Centre for Artificial Intelligence' then array['AI']
              when 'Department of Internet of Things(EE)' then array['IOT']
              when 'Centre for Computer Science and Technology' then array['CST', 'CCST']
              when 'School of Engineering Mathematics & Computing' then array['EMC', 'MAC']
              when 'School of Chemical Engineering' then array['CHE']
              else array[]::text[]
            end
          )
        )
    )
$$;

revoke all on function public.answer_key_department_matches(text) from public, anon, authenticated;
grant execute on function public.answer_key_department_matches(text) to authenticated;

create policy "students read matching published answer keys"
  on public.answer_keys for select to authenticated
  using (
    is_published
    and public.exgrev_role() = 'student'
    and exists (
      select 1
      from public.users as student
      where student.account_identifier = public.exgrev_user_id()
        and lower(regexp_replace(trim(coalesce(student."Ex Factor", '')), '[_-]+', ' ', 'g')) = 'student'
        and length(trim(coalesce(student."User ID", ''))) >= 6
        and answer_keys.branch_code =
          upper(substr(trim(student."User ID"), 3, 2))
        and answer_keys.admission_year =
          case
            when substr(trim(student."User ID"), 5, 2) ~ '^[0-9]{2}$'
            then 2000 + substr(trim(student."User ID"), 5, 2)::integer
            else null
          end
    )
  );

create policy "staff read answer keys in own department"
  on public.answer_keys for select to authenticated
  using (
    public.exgrev_role() = 'examination cell'
    or (
      public.exgrev_role() = 'teaching staff'
      and public.answer_key_department_matches(answer_keys.department)
    )
  );

create policy "staff insert answer keys in own department"
  on public.answer_keys for insert to authenticated
  with check (
    uploaded_by = public.exgrev_user_id()
    and (
      public.exgrev_role() = 'examination cell'
      or (
        public.exgrev_role() = 'teaching staff'
        and public.answer_key_department_matches(answer_keys.department)
      )
    )
  );

create policy "examination cell update answer keys"
  on public.answer_keys for update to authenticated
  using (public.exgrev_role() = 'examination cell')
  with check (public.exgrev_role() = 'examination cell');

create policy "teachers update own answer keys in own department"
  on public.answer_keys for update to authenticated
  using (
    public.exgrev_role() = 'teaching staff'
    and uploaded_by = public.exgrev_user_id()
    and public.answer_key_department_matches(answer_keys.department)
  )
  with check (
    public.exgrev_role() = 'teaching staff'
    and uploaded_by = public.exgrev_user_id()
    and public.answer_key_department_matches(answer_keys.department)
  );

create or replace function public.publish_answer_key(
  target_subject_code text,
  target_subject_name text,
  target_admission_year smallint,
  target_branch_code text,
  target_branch_name text,
  target_department text,
  target_semester text,
  target_title text,
  target_drive_url text
)
returns public.answer_keys
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_answer_key public.answer_keys;
  current_user_id text := public.exgrev_user_id();
  current_role text := public.exgrev_role();
begin
  if current_user_id is null or current_role not in ('examination cell', 'teaching staff') then
    raise exception using errcode = '42501', message = 'Only authorized staff can publish answer keys';
  end if;
  if target_subject_code is null or length(btrim(target_subject_code)) not between 1 and 50
    or target_subject_name is null or length(btrim(target_subject_name)) not between 1 and 200
    or target_branch_name is null or length(btrim(target_branch_name)) not between 1 and 200
    or target_department is null
    or target_semester is null or length(btrim(target_semester)) not between 1 and 30
    or target_title is null or length(btrim(target_title)) not between 1 and 200
    or target_drive_url is null
    or target_drive_url !~* '^https?://(drive[.]google[.]com|docs[.]google[.]com)(/|[?#]|$)'
  then
    raise exception using errcode = '22023', message = 'Answer-key details are missing or invalid';
  end if;

  insert into public.answer_keys (
    subject_code,
    subject_name,
    admission_year,
    branch_code,
    branch_name,
    department,
    semester,
    title,
    drive_url,
    is_published,
    uploaded_by
  )
  values (
    upper(btrim(target_subject_code)),
    btrim(target_subject_name),
    target_admission_year,
    upper(btrim(target_branch_code)),
    btrim(target_branch_name),
    btrim(target_department),
    btrim(target_semester),
    btrim(target_title),
    btrim(target_drive_url),
    true,
    current_user_id
  )
  returning * into created_answer_key;

  return created_answer_key;
end
$$;

create or replace function public.update_answer_key(
  target_answer_key_id uuid,
  target_subject_code text,
  target_subject_name text,
  target_admission_year smallint,
  target_branch_code text,
  target_branch_name text,
  target_department text,
  target_semester text,
  target_title text,
  target_drive_url text
)
returns public.answer_keys
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_answer_key public.answer_keys;
  current_role text := public.exgrev_role();
begin
  if public.exgrev_user_id() is null or current_role not in ('examination cell', 'teaching staff') then
    raise exception using errcode = '42501', message = 'Only authorized staff can update answer keys';
  end if;
  if target_subject_code is null or length(btrim(target_subject_code)) not between 1 and 50
    or target_subject_name is null or length(btrim(target_subject_name)) not between 1 and 200
    or target_branch_name is null or length(btrim(target_branch_name)) not between 1 and 200
    or target_department is null
    or target_semester is null or length(btrim(target_semester)) not between 1 and 30
    or target_title is null or length(btrim(target_title)) not between 1 and 200
    or target_drive_url is null
    or target_drive_url !~* '^https?://(drive[.]google[.]com|docs[.]google[.]com)(/|[?#]|$)'
  then
    raise exception using errcode = '22023', message = 'Answer-key details are missing or invalid';
  end if;

  update public.answer_keys
  set subject_code = upper(btrim(target_subject_code)),
      subject_name = btrim(target_subject_name),
      admission_year = target_admission_year,
      branch_code = upper(btrim(target_branch_code)),
      branch_name = btrim(target_branch_name),
      department = btrim(target_department),
      semester = btrim(target_semester),
      title = btrim(target_title),
      drive_url = btrim(target_drive_url)
  where id = target_answer_key_id
  returning * into updated_answer_key;

  if not found then
    raise exception using errcode = '42501', message = 'You cannot update this answer key';
  end if;
  return updated_answer_key;
end
$$;

create or replace function public.set_answer_key_published(
  target_answer_key_id uuid,
  target_is_published boolean
)
returns public.answer_keys
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_answer_key public.answer_keys;
  current_role text := public.exgrev_role();
begin
  if public.exgrev_user_id() is null or current_role not in ('examination cell', 'teaching staff') then
    raise exception using errcode = '42501', message = 'Only authorized staff can change answer-key publication status';
  end if;
  if target_is_published is null then
    raise exception using errcode = '22023', message = 'Publication status is required';
  end if;

  update public.answer_keys
  set is_published = target_is_published
  where id = target_answer_key_id
  returning * into updated_answer_key;

  if not found then
    raise exception using errcode = '42501', message = 'You cannot change this answer key';
  end if;
  return updated_answer_key;
end
$$;

do $$
declare
  existing_function record;
begin
  for existing_function in
    select p.oid::regprocedure as signature
    from pg_proc as p
    join pg_namespace as n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname in ('publish_answer_key', 'delete_answer_key')
  loop
    execute format(
      'revoke all on function %s from public, anon, authenticated',
      existing_function.signature
    );
  end loop;
end
$$;

revoke all on function public.answer_keys_touch_updated_at() from public, anon, authenticated;
revoke all on function public.publish_answer_key(text, text, smallint, text, text, text, text, text, text)
  from public, anon, authenticated;
revoke all on function public.update_answer_key(uuid, text, text, smallint, text, text, text, text, text, text)
  from public, anon, authenticated;
revoke all on function public.set_answer_key_published(uuid, boolean)
  from public, anon, authenticated;

grant execute on function public.publish_answer_key(text, text, smallint, text, text, text, text, text, text)
  to authenticated;
grant execute on function public.update_answer_key(uuid, text, text, smallint, text, text, text, text, text, text)
  to authenticated;
grant execute on function public.set_answer_key_published(uuid, boolean)
  to authenticated;

notify pgrst, 'reload schema';

commit;
