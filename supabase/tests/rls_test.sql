-- Database tests for AquaSense (Phase 2).
-- Run locally with:  npx supabase test db
-- Everything runs inside a transaction and is rolled back at the end.
-- Counts for the admin are limited to this test's own rows, so the tests
-- also pass on a database that already has other data (e.g. after seed:dev).
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ---------- test data (as the postgres superuser) ----------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.local', '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'c1@test.local',    '{"full_name":"Customer One","role":"admin"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'c2@test.local',    '{"full_name":"Customer Two"}');

-- 1–2: profiles are created by the trigger, always as customer (metadata role ignored)
select is((select count(*)::int from public.profiles where email like '%@test.local'), 3, 'trigger creates a profile per auth user');
select is((select role from public.profiles where email = 'c1@test.local'), 'customer',
          'sign-up metadata cannot make a user admin');

update public.profiles set role = 'admin' where email = 'admin@test.local';

insert into public.devices (id, device_id, user_id, device_name, device_token_hash) values
  ('10000000-0000-0000-0000-000000000001', 'AQ-T1', '00000000-0000-0000-0000-0000000000c1', 'C1 tank', 'hash1'),
  ('10000000-0000-0000-0000-000000000002', 'AQ-T2', '00000000-0000-0000-0000-0000000000c2', 'C2 tank', 'hash2'),
  ('10000000-0000-0000-0000-000000000003', 'AQ-T3', null, 'Unassigned', 'hash3');

insert into public.readings (device_id, temperature, tds, ec, water_status) values
  ('10000000-0000-0000-0000-000000000001', 25.0, 300, 600, 'Normal'),
  ('10000000-0000-0000-0000-000000000002', 26.0, 310, 620, 'Normal');
-- 3: an invalid TDS reading is stored as NULL + sensor_error
select lives_ok($$ insert into public.readings (device_id, temperature, tds, ec, water_status, sensor_error)
                   values ('10000000-0000-0000-0000-000000000001', 25.0, null, null, 'Sensor error', 'TDS_NO_RESPONSE') $$,
                'invalid TDS can be stored as NULL with sensor_error');
-- 4: a reading with missing TDS and NO error is rejected
select throws_ok($$ insert into public.readings (device_id, temperature, tds, water_status)
                    values ('10000000-0000-0000-0000-000000000001', 25.0, null, 'Normal') $$,
                 '23514', null, 'missing TDS without sensor_error is rejected');
-- 5: out-of-range temperature is rejected
select throws_ok($$ insert into public.readings (device_id, temperature, tds, water_status)
                    values ('10000000-0000-0000-0000-000000000001', 500, 300, 'Normal') $$,
                 '23514', null, 'out-of-range temperature is rejected');

insert into public.device_alerts (device_id, alert_type, message, severity) values
  ('10000000-0000-0000-0000-000000000001', 'offline', 'C1 offline', 'medium'),
  ('10000000-0000-0000-0000-000000000002', 'offline', 'C2 offline', 'medium');
-- 6: a second OPEN alert of the same type for the same device is rejected
select throws_ok($$ insert into public.device_alerts (device_id, alert_type, message, severity)
                    values ('10000000-0000-0000-0000-000000000001', 'offline', 'dup', 'medium') $$,
                 '23505', null, 'duplicate open alert is rejected');

insert into public.activity_logs (user_id, action) values
  ('00000000-0000-0000-0000-0000000000c1', 'auth.login'),
  ('00000000-0000-0000-0000-0000000000c2', 'auth.login');

-- ---------- as customer 1 ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);

select is((select count(*)::int from public.devices), 1, 'customer 1 sees only 1 device');                 -- 7
select is((select device_id from public.devices), 'AQ-T1', 'customer 1 sees their own device');           -- 8
select is((select count(*)::int from public.readings), 2, 'customer 1 sees only readings of own device'); -- 9
select is((select count(*)::int from public.device_alerts), 1, 'customer 1 sees only own alerts');        -- 10
select is((select count(*)::int from public.profiles), 1, 'customer 1 sees only own profile');            -- 11
select is((select count(*)::int from public.activity_logs), 1, 'customer 1 sees only own activity');      -- 12
select is(public.is_admin(), false, 'customer 1 is not admin');                                           -- 13
select throws_ok($$ select device_token_hash from public.devices $$, '42501', null,
                 'customer cannot read device_token_hash');                                               -- 14
select throws_ok($$ insert into public.readings (device_id, temperature, tds, water_status)
                    values ('10000000-0000-0000-0000-000000000001', 25, 300, 'Normal') $$,
                 '42501', null, 'customer cannot insert readings');                                       -- 15
select throws_ok($$ update public.profiles set role = 'admin' $$, '42501', null,
                 'customer cannot change their role');                                                    -- 16
select throws_ok($$ update public.devices set user_id = '00000000-0000-0000-0000-0000000000c1' $$, '42501', null,
                 'customer cannot reassign devices');                                                     -- 17
select is((select count(*)::int from public.app_settings), 1, 'customer can read thresholds');           -- 18

-- ---------- as customer 2 ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
select is((select device_id from public.devices), 'AQ-T2', 'customer 2 sees only their own device');      -- 19
select is((select count(*)::int from public.readings), 1, 'customer 2 sees only own readings');           -- 20

-- ---------- as admin ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.devices where device_id like 'AQ-T%'), 3, 'admin sees all devices');                       -- 21
select is((select count(*)::int from public.readings r join public.devices d on d.id = r.device_id where d.device_id like 'AQ-T%'), 3, 'admin sees all readings');                     -- 22

-- ---------- anonymous ----------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select count(*) from public.devices $$, '42501', null, 'anon cannot read devices');   -- 23
select throws_ok($$ select count(*) from public.readings $$, '42501', null, 'anon cannot read readings'); -- 24

select * from finish();
rollback;
