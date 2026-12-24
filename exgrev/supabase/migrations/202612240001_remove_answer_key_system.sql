begin;

-- Drop table
drop table if exists public.answer_keys cascade;

-- Drop RPC functions
drop function if exists public.publish_answer_key;
drop function if exists public.update_answer_key;
drop function if exists public.set_answer_key_published;
drop function if exists public.answer_key_department_matches;
drop function if exists public.answer_keys_touch_updated_at;

commit;
