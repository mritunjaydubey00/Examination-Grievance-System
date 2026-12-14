# Supabase security remediation preflight

This checklist is for preparing changes in a non-production Supabase project.
It is not proof that the current live database matches the repository migrations.
Do not apply policy changes to production as part of this preflight.

## Current preparation status

- [ ] Confirm the target is a development or staging project; record its project
  reference in the team's access-controlled issue tracker, not in this file.
- [ ] Run `security_inventory.sql` in the target project's SQL Editor and save
  the results in an access-controlled location outside this repository.
- [ ] In Supabase Dashboard, record the Auth leaked-password-protection setting
  and relevant project/extension configuration. Do not include credentials,
  user records, or Auth secrets in the export.
- [x] Identify the application flows represented in this checkout (see below).
- [x] Prepare the per-finding review and test checklist below.
- [ ] Compare the live inventory with the migration history and have a senior
  developer approve the proposed remediation before writing migrations.

The tracked Supabase config has no project reference, and the Supabase CLI is
not installed on the current PATH. The application setup guide applies SQL
migrations manually in the Supabase SQL Editor. No database connection or
staging project has been selected for this task. Do not inspect or copy local
environment files to obtain credentials; have the project owner identify the
staging target through the team's approved access process.

## Repository findings to compare with staging

These are observations from tracked source, not a live database export:

- `202611020001_users_edit_own_profile.sql` revokes broad `UPDATE` and grants
  updates only on `Full Name`, `Department`, `Branch`, and `Phone Number`.
  Confirm this migration was applied and check for additional grants/policies.
- `202609290001_grievances.sql` has an assigned-faculty update policy whose
  `USING` and `WITH CHECK` both require the current assignee. The reported
  teaching-staff policy name differs; compare every live update policy because
  permissive policies can combine.
- The same initial migration scopes student grievance inserts to the caller's
  identity. No late-entry-request table or policy was found in the tracked
  migrations; inspect the live database before designing that change.
- The initial `grievance-documents` upload path is
  `userId/randomized-file-name`, while thread attachments use
  `grievanceId/userId/randomized-file-name`. Confirm how existing grievance
  document objects map to grievance rows before changing Storage access.
- The tracked migrations do not define the reported answer-key buckets or
  late-entry QR tables/functions. Check the live database and application
  project before treating these findings as current or unused.
- The email outbox migration enables RLS, revokes client-role access, and
  grants access to `service_role`. Preserve this server-only behavior unless
  the architecture is intentionally changed.

## Application flows to include in review

- **Profile:** signed-in users edit permitted profile details; staff role is
  sourced from the `users` record.
- **Student grievances:** submit a grievance and upload supporting documents;
  the client sends `student_user_id` and uploads files to the private
  `grievance-documents` bucket.
- **Staff grievance work:** examination-cell staff assign/forward grievances;
  teaching staff load assigned grievances and add remarks.
- **Thread attachments:** participants upload to
  `grievance-thread-attachments` using grievance and user IDs in the object
  path.
- **Live-database-only flows:** late-entry requests/QR verification, answer-key
  publication and access, and any functions reported by the Supabase advisor.
  Locate their callers and owners in the target project before changing grants.

## Per-finding migration and verification checklist

Create additive, timestamp-prefixed migrations only after reviewing the live
inventory. Never edit an already-applied migration. Each migration must be
reviewed, tested in staging, and paired with its rollback/recovery procedure.

### User role and profile updates

- [ ] Verify effective table and column grants, all `users` policies, and
  whether the profile migration above is applied.
- The current profile UI and `updateOwnUserProfile` service allow users to
  update only `Phone Number`. The original profile migration also granted
  `Full Name`, `Department`, and `Branch`; the additive migration
  `202612140001_users_phone_only_profile.sql` revokes those and any other
  column-level update grants for `PUBLIC`, `anon`, and `authenticated`, then
  grants only `Phone Number` to `authenticated`.
- That migration also reinstates the own-row update policy and adds a
  restrictive guard so another permissive update policy cannot let an
  authenticated user update someone else's row. Staff-role changes should
  remain in the trusted admin/server path, not through the browser client.
- [ ] Before applying, confirm any trusted admin workflow that updates
  `public.users` runs through service-role/backend or SQL access, not as the
  ordinary `authenticated` role.
- [ ] In staging, verify grants with `has_table_privilege` /
  `has_column_privilege`: table-level UPDATE is false; Phone Number UPDATE is
  true; `Ex Factor`, `account_identifier`, and other profile columns are
  false for `authenticated`.
- [ ] Test through the app or authenticated API with two staging accounts:
  own phone update succeeds; an attempted role/identity update is rejected;
  updating the other account affects zero rows; the trusted admin role-change
  path still works. Do not use the SQL Editor for these behavior tests because
  its privileged role can bypass RLS.

### Late-entry request ownership

- [ ] Locate the live table, identity mapping, insert path, and every policy.
- [ ] If needed, add a migration that binds the inserted owner to the
  authenticated student's identity.
- [ ] Test: student can create a request for themselves; cannot create one for
  another student or alter ownership; non-students cannot create requests.

### Teaching-staff grievance updates

- [ ] Compare all live grievance `UPDATE` policies and effective grants with
  the assignment workflow.
- [ ] If needed, add a migration that prevents changes to protected fields and
  checks the updated row remains within the staff member's assignment.
- [ ] Test: assigned staff can make permitted changes; unassigned staff cannot
  update; assignment, ownership, and protected decision fields cannot be
  changed through an unintended path; examination-cell workflow still works.

### Grievance-document Storage access

- [ ] Map existing object paths and stored document references to grievance
  rows; decide how participant access will be derived without breaking old
  attachments.
- [ ] If needed, add a migration for narrowly scoped read/upload/delete
  policies and coordinate any required path or application changes.
- [ ] Test: students and assigned staff can access only permitted files;
  unrelated staff and other students cannot read, upload, or delete them;
  existing legitimate attachments remain accessible.

### `SECURITY DEFINER` functions and function grants

- [ ] Inventory each advisor finding, definition, owner, callers, and function
  grants. Identify which functions need API execution and by which roles.
- [ ] For each confirmed excess grant, add a migration that revokes only the
  unnecessary execution privilege and grants the minimum intended roles.
- [ ] Test intended function calls for each authorized role and verify
  unauthorized roles cannot invoke or use the function to bypass table access.

### Mutable `search_path`

- [ ] Inspect the live definitions of `sync_grievance_title_subject`,
  `prevent_past_grievance_due_date`, and `get_exgrev_account_id`; compare them
  with tracked definitions and identify dependencies.
- [ ] If the live functions have mutable paths, add a migration setting an
  explicit safe path and schema-qualifying sensitive references as needed.
- [ ] Test every affected trigger and function with the application workflows
  that depend on it.

### Broad identity access and answer-key bucket

- [ ] Identify the exact identity fields needed by each staff workflow and
  confirm which answer-key bucket the app uses.
- [ ] If access is broader than required, add migrations to narrow identity
  exposure and bucket operations to intended roles.
- [ ] Test staff search/assignment and the intended answer-key read, upload,
  and delete workflows; verify other roles and unused buckets are denied.

### Server-only tables, Auth, and extensions

- [ ] Confirm `grievance_email_outbox` and `late_entry_qr_sessions` are
  server-only; preserve denial for ordinary client roles unless a documented
  client use case requires a narrowly scoped policy.
- [ ] Enable leaked-password protection in Auth settings if available, then
  test signup and password-change flows.
- [ ] Inspect why `pg_net` is installed in `public`. If changing its schema,
  plan a separate migration only after checking extension and function
  dependencies; test scheduled/email notification workflows.

## Role-based test matrix

Use staging test accounts with representative data. Record expected and actual
results without storing passwords or tokens.

| Action | Anonymous | Student (owner) | Student (other) | Assigned teaching staff | Unassigned teaching staff | Examination cell |
| --- | --- | --- | --- | --- | --- | --- |
| Read/update own profile fields | Deny | Allowed fields only | Allowed fields only | Allowed fields only | Allowed fields only | Admin workflow only |
| Change profile role/identity | Deny | Deny | Deny | Deny | Deny | Approved admin flow only |
| Create grievance/request | Deny | Own identity only | Own identity only | Deny | Deny | As designed |
| Read/update grievance | Deny | Own grievance only | Deny | Assigned grievance and allowed fields | Deny | Authorized workflow |
| Read grievance documents | Deny | Own/participant files only | Deny | Assigned grievance only | Deny | Authorized workflow |
| Execute privileged API functions | Deny unless explicitly public | Minimum intended functions | Minimum intended functions | Minimum intended functions | Minimum intended functions | Minimum intended functions |
| Access server-only tables | Deny | Deny | Deny | Deny | Deny | Deny |

Adjust a cell only when the documented product workflow requires it, and record
the reason with the test results.

## Deploy gate

- [ ] Staging inventory captured and compared with tracked migrations.
- [ ] Every proposed migration reviewed by a senior developer.
- [ ] Migration applied and role matrix passed in staging.
- [ ] Relevant app workflows and Supabase advisor findings rechecked.
- [ ] Production rollout and rollback plan approved separately.
