-- Read-only metadata inventory for a Supabase SQL Editor session.
-- Save query results outside the repository in an access-controlled location.
-- Function definitions can contain sensitive literals; inspect and redact
-- before exporting or sharing results. This script does not read user rows.

-- RLS state for application and Storage tables.
select
  namespace.nspname as schema_name,
  relation.relname as table_name,
  relation.relrowsecurity as rls_enabled,
  relation.relforcerowsecurity as rls_forced
from pg_class as relation
join pg_namespace as namespace on namespace.oid = relation.relnamespace
where relation.relkind in ('r', 'p')
  and namespace.nspname in ('public', 'storage')
order by namespace.nspname, relation.relname;

-- Policies and their row predicates.
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual as using_expression,
  with_check as with_check_expression
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;

-- Table-level grants.
select
  table_schema,
  table_name,
  grantee,
  privilege_type,
  is_grantable
from information_schema.role_table_grants
where table_schema in ('public', 'storage')
order by table_schema, table_name, grantee, privilege_type;

-- Column-level grants (important when table-wide UPDATE has been revoked).
select
  table_schema,
  table_name,
  column_name,
  grantee,
  privilege_type,
  is_grantable
from information_schema.role_column_grants
where table_schema in ('public', 'storage')
order by table_schema, table_name, column_name, grantee, privilege_type;

-- Definitions and security properties for public functions.
select
  namespace.nspname as schema_name,
  proc.proname as function_name,
  pg_get_function_identity_arguments(proc.oid) as identity_arguments,
  pg_get_userbyid(proc.proowner) as owner_name,
  proc.prosecdef as security_definer,
  proc.proconfig as function_settings,
  pg_get_functiondef(proc.oid) as function_definition
from pg_proc as proc
join pg_namespace as namespace on namespace.oid = proc.pronamespace
where namespace.nspname = 'public'
  and proc.prokind = 'f'
order by proc.proname, pg_get_function_identity_arguments(proc.oid);

-- Effective EXECUTE grants, including PUBLIC and inherited default ACLs.
select
  namespace.nspname as schema_name,
  proc.proname as function_name,
  pg_get_function_identity_arguments(proc.oid) as identity_arguments,
  pg_get_userbyid(proc.proowner) as owner_name,
  case
    when function_acl.grantee = 0 then 'PUBLIC'
    else grantee_role.rolname
  end as grantee,
  function_acl.privilege_type,
  function_acl.is_grantable
from pg_proc as proc
join pg_namespace as namespace on namespace.oid = proc.pronamespace
cross join lateral aclexplode(
  coalesce(proc.proacl, acldefault('f', proc.proowner))
) as function_acl
left join pg_roles as grantee_role
  on grantee_role.oid = function_acl.grantee
where namespace.nspname = 'public'
  and proc.prokind = 'f'
  and function_acl.privilege_type = 'EXECUTE'
order by proc.proname, identity_arguments, grantee;

-- Storage bucket configuration (metadata only; no object names or contents).
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;

-- Installed extension and schema placement.
select
  extension.extname as extension_name,
  namespace.nspname as schema_name
from pg_extension as extension
join pg_namespace as namespace on namespace.oid = extension.extnamespace
order by extension.extname;
