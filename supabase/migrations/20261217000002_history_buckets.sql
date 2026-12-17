-- Phase 5: averaged history for charts.
-- A month of 5-second readings is ~500,000 rows, far too many for a chart.
-- This returns one averaged point per time bucket. Invalid (NULL) values
-- are ignored by avg(), so sensor errors never pull averages towards 0.
-- SECURITY INVOKER (default): RLS still applies when called by a user.
create function public.readings_history(
  p_device_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_bucket_seconds int
)
returns table (
  bucket        timestamptz,
  temperature   numeric,
  tds           numeric,
  ec            numeric,
  readings      bigint,
  errors        bigint
)
language sql
stable
set search_path = ''
as $$
  select
    to_timestamp(floor(extract(epoch from r.created_at) / p_bucket_seconds) * p_bucket_seconds) as bucket,
    round(avg(r.temperature), 2),
    round(avg(r.tds), 1),
    round(avg(r.ec), 1),
    count(*),
    count(*) filter (where r.sensor_error is not null)
  from public.readings r
  where r.device_id = p_device_id
    and r.created_at >= p_from
    and r.created_at <= p_to
  group by 1
  order by 1;
$$;

revoke execute on function public.readings_history(uuid, timestamptz, timestamptz, int) from anon, public;
grant execute on function public.readings_history(uuid, timestamptz, timestamptz, int) to authenticated, service_role;
