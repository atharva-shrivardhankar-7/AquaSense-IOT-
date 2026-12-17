-- =====================================================================
-- AquaSense IoT — initial database schema (Phase 2)
--
-- One Supabase project, shared tables. Customers are separated by
-- Row Level Security (RLS), not by separate databases.
--
-- Security model:
--   * The browser uses the public "anon" key + the logged-in user's JWT.
--     RLS decides what that user can read. Browsers can write almost nothing.
--   * All writes (readings, devices, alerts, logs) go through the Node.js
--     API, which uses the service_role key on the server only.
--   * A user's role (admin/customer) lives in public.profiles and can only
--     be changed by the server or in the Supabase dashboard — never by the
--     browser and never from sign-up metadata.
--   * Device tokens are stored only as a SHA-256 hash.
-- =====================================================================

-- ---------------------------------------------------------------------
-- profiles: one row per auth user
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  email       text not null,
  role        text not null default 'customer' check (role in ('admin', 'customer')),
  created_at  timestamptz not null default now()
);

-- Create a profile automatically for every new auth user.
-- Role is ALWAYS 'customer' here; sign-up metadata cannot make an admin.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Trusted admin check, used by RLS policies. Reads the role from the
-- database, not from anything the browser sends.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------
-- devices
-- ---------------------------------------------------------------------
create table public.devices (
  id                 uuid primary key default gen_random_uuid(),
  device_id          text not null unique check (device_id ~ '^[A-Za-z0-9_-]{3,40}$'),
  user_id            uuid references public.profiles (id) on delete set null,
  device_name        text not null,
  location           text not null default '',
  device_token_hash  text not null,              -- SHA-256 hex of the device token
  is_active          boolean not null default true,
  last_seen          timestamptz,
  created_at         timestamptz not null default now()
);
create index devices_user_id_idx on public.devices (user_id);

-- ---------------------------------------------------------------------
-- readings
-- Measurement columns are NULLABLE on purpose: an invalid sensor value is
-- stored as NULL with sensor_error set, never as a fake 0.
-- ---------------------------------------------------------------------
create table public.readings (
  id            bigint generated always as identity primary key,
  device_id     uuid not null references public.devices (id) on delete cascade,
  temperature   numeric(5, 2) check (temperature between -55 and 125),  -- °C (DS18B20 range)
  tds           numeric(7, 1) check (tds between 0 and 10000),         -- ppm
  ec            numeric(8, 1) check (ec between 0 and 20000),          -- µS/cm
  water_status  text not null check (water_status in ('Normal', 'Check water', 'Sensor error')),
  sensor_error  text check (sensor_error is null or length(sensor_error) <= 64),
  created_at    timestamptz not null default now(),
  -- If no sensor error is reported, both measurements must be present.
  constraint readings_valid_or_error check (
    sensor_error is not null or (temperature is not null and tds is not null)
  )
);
create index readings_device_time_idx on public.readings (device_id, created_at desc);

-- ---------------------------------------------------------------------
-- device_alerts
-- resolved_at = null means the alert is still "open". The partial unique
-- index allows only ONE open alert per device and type, so repeated
-- polling cannot create duplicates.
-- ---------------------------------------------------------------------
create table public.device_alerts (
  id           bigint generated always as identity primary key,
  device_id    uuid not null references public.devices (id) on delete cascade,
  alert_type   text not null check (alert_type in ('offline', 'sensor_error', 'water_status')),
  message      text not null,
  severity     text not null check (severity in ('low', 'medium', 'high')),
  is_read      boolean not null default false,
  resolved_at  timestamptz,
  created_at   timestamptz not null default now()
);
create unique index device_alerts_one_open_idx
  on public.device_alerts (device_id, alert_type) where resolved_at is null;
create index device_alerts_device_time_idx on public.device_alerts (device_id, created_at desc);

-- ---------------------------------------------------------------------
-- activity_logs
-- ---------------------------------------------------------------------
create table public.activity_logs (
  id           bigint generated always as identity primary key,
  user_id      uuid references public.profiles (id) on delete set null,
  action       text not null,
  description  text not null default '',
  created_at   timestamptz not null default now()
);
create index activity_logs_time_idx on public.activity_logs (created_at desc);

-- ---------------------------------------------------------------------
-- app_settings: one row of configurable thresholds.
-- DEFAULTS ARE EXAMPLES ONLY — calibrate for the real aquarium/water type.
-- ---------------------------------------------------------------------
create table public.app_settings (
  id                     int primary key default 1 check (id = 1),
  tds_max                numeric not null default 500,  -- ppm, example
  temp_min               numeric not null default 22,   -- °C, example
  temp_max               numeric not null default 30,   -- °C, example
  offline_after_seconds  int not null default 60 check (offline_after_seconds between 10 and 86400),
  updated_at             timestamptz not null default now()
);
insert into public.app_settings (id) values (1);

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles       enable row level security;
alter table public.devices        enable row level security;
alter table public.readings       enable row level security;
alter table public.device_alerts  enable row level security;
alter table public.activity_logs  enable row level security;
alter table public.app_settings   enable row level security;

-- Browsers (anon / authenticated) get READ access only, and only through
-- the policies below. Writes are done by the API with the service role.
revoke all on public.profiles, public.devices, public.readings,
              public.device_alerts, public.activity_logs, public.app_settings
  from anon, authenticated;

grant select on public.profiles, public.readings, public.device_alerts,
                public.activity_logs, public.app_settings
  to authenticated;

-- Hide device_token_hash from browsers: grant only the safe columns.
grant select (id, device_id, user_id, device_name, location, is_active, last_seen, created_at)
  on public.devices to authenticated;

-- profiles: own row, or everything for admins
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

-- devices: devices assigned to me, or everything for admins
create policy "devices: read own or admin" on public.devices
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- readings: readings of my devices, or everything for admins
create policy "readings: read own devices or admin" on public.readings
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.devices d
               where d.id = readings.device_id and d.user_id = (select auth.uid()))
  );

-- alerts: alerts of my devices, or everything for admins
create policy "alerts: read own devices or admin" on public.device_alerts
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.devices d
               where d.id = device_alerts.device_id and d.user_id = (select auth.uid()))
  );

-- activity logs: my own entries, or everything for admins
create policy "activity: read own or admin" on public.activity_logs
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- settings: any logged-in user may read thresholds
create policy "settings: read" on public.app_settings
  for select to authenticated
  using (true);

-- The helper functions must not be callable by anonymous users.
revoke execute on function public.is_admin() from anon, public;
grant execute on function public.is_admin() to authenticated;
revoke execute on function public.handle_new_user() from anon, authenticated, public;
