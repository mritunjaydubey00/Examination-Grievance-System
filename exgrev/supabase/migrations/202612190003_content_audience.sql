alter table public.notices
  add column if not exists target_audience text;

alter table public.guidelines
  add column if not exists target_audience text;

update public.notices
set target_audience = 'both'
where target_audience is null
   or target_audience not in ('students', 'faculty', 'both');

update public.guidelines
set target_audience = 'both'
where target_audience is null
   or target_audience not in ('students', 'faculty', 'both');

alter table public.notices
  alter column target_audience set default 'both',
  alter column target_audience set not null;

alter table public.guidelines
  alter column target_audience set default 'both',
  alter column target_audience set not null;

notify pgrst, 'reload schema';
