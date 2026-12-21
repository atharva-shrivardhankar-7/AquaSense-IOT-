-- Explicit privileges for the server key (service_role / sb_secret_...).
--
-- Newer hosted Supabase projects no longer give automatic table privileges
-- to the API roles, so the backend got "permission denied for table
-- app_settings". The browser roles (anon/authenticated) are already handled
-- explicitly in the first migration and are NOT widened here.
--
-- service_role bypasses RLS and is only ever used by the Node.js API on the
-- server. Never put its key in the frontend or the ESP32.

grant usage on schema public to service_role, authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Future tables/sequences/functions created by later migrations.
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
