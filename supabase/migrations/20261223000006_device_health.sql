-- Real-device support: duplicate protection, delayed uploads and device health.
-- Safe to run on a live database: only adds nullable columns and an index.

-- readings.message_id: unique ID the ESP32 gives each measurement. If the reply
-- to an upload is lost, the device sends the same reading again; the unique
-- index stops it from being stored twice. Older firmware leaves it NULL.
alter table public.readings add column if not exists message_id text
  check (message_id is null or message_id ~ '^[A-Za-z0-9-]{1,40}$');
create unique index if not exists readings_device_message_idx
  on public.readings (device_id, message_id);

-- Last health report sent by the device together with a reading.
alter table public.devices add column if not exists firmware_version text
  check (firmware_version is null or length(firmware_version) <= 20);
alter table public.devices add column if not exists wifi_rssi_dbm int;
alter table public.devices add column if not exists uptime_seconds bigint;

-- Browsers read devices column by column (device_token_hash stays hidden).
grant select (firmware_version, wifi_rssi_dbm, uptime_seconds)
  on public.devices to authenticated;

-- Make the API see the new columns immediately.
notify pgrst, 'reload schema';
