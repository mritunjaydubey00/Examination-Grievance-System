alter table public.guidelines
  add column if not exists category text;

update public.guidelines
set category = coalesce(category, '')
where category is null;

alter table public.guidelines
  alter column category set default '',
  alter column category set not null;

notify pgrst, 'reload schema';
