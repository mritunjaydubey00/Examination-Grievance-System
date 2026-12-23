alter table public.notices
  add column if not exists reference_number text,
  add column if not exists category text;

update public.notices
set reference_number = coalesce(reference_number, ''),
    category = coalesce(category, '')
where reference_number is null
   or category is null;

alter table public.notices
  alter column reference_number set default '',
  alter column category set default '',
  alter column reference_number set not null,
  alter column category set not null;

notify pgrst, 'reload schema';
