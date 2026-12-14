begin;

alter table public.users enable row level security;

revoke update on table public.users from public, anon, authenticated;

do $$
declare
  target_column text;
begin
  for target_column in
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'users'
  loop
    execute format(
      'revoke update (%I) on table public.users from public, anon, authenticated',
      target_column
    );
  end loop;
end
$$;

grant update ("Phone Number") on table public.users to authenticated;

do $$
declare
  target_column text;
begin
  if not has_column_privilege(
    'authenticated',
    'public.users',
    'Phone Number',
    'UPDATE'
  ) then
    raise exception 'Authenticated users must retain phone-number profile updates';
  end if;

  for target_column in
    select column_name
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'users'
  loop
    if has_column_privilege('anon', 'public.users', target_column, 'UPDATE') then
      raise exception 'Anonymous users retain UPDATE on public.users.%', target_column;
    end if;

    if target_column <> 'Phone Number'
      and has_column_privilege(
        'authenticated',
        'public.users',
        target_column,
        'UPDATE'
      ) then
      raise exception 'Authenticated users retain UPDATE on public.users.%', target_column;
    end if;
  end loop;
end
$$;

drop policy if exists "users update own profile" on public.users;
create policy "users update own profile"
  on public.users for update to authenticated
  using (account_identifier = public.exgrev_user_id())
  with check (account_identifier = public.exgrev_user_id());

drop policy if exists "authenticated users update only own profile row"
  on public.users;
create policy "authenticated users update only own profile row"
  on public.users as restrictive for update to authenticated
  using (account_identifier = public.exgrev_user_id())
  with check (account_identifier = public.exgrev_user_id());

commit;
