// Alert rules. Each (device, alert_type) has at most ONE open alert
// (enforced by a unique index), so repeated readings or polling cycles
// never create duplicates. An alert is "resolved" when the problem ends.
import { db } from '../supabase.js';

async function openAlert(deviceId, type, message, severity) {
  const { error } = await db.from('device_alerts').insert({ device_id: deviceId, alert_type: type, message, severity });
  // 23505 = an open alert of this type already exists. That's fine.
  if (error && error.code !== '23505') throw error;
}

async function resolveAlert(deviceId, type) {
  const { error } = await db
    .from('device_alerts')
    .update({ resolved_at: new Date().toISOString() })
    .eq('device_id', deviceId)
    .eq('alert_type', type)
    .is('resolved_at', null);
  if (error) throw error;
}

// Called after every saved reading.
// `previousStatus` is the water_status of the reading before this one (or null).
export async function evaluateReadingAlerts(device, reading, previousStatus) {
  // Device is sending again → close any offline alert.
  await resolveAlert(device.id, 'offline');

  if (reading.sensor_error) {
    await openAlert(device.id, 'sensor_error', `Sensor error on ${device.device_id}: ${reading.sensor_error}`, 'high');
  } else {
    await resolveAlert(device.id, 'sensor_error');
  }

  // Water status change between two valid statuses (Normal <-> Check water).
  const now = reading.water_status;
  if (previousStatus && previousStatus !== now && now !== 'Sensor error' && previousStatus !== 'Sensor error') {
    // Close the previous change alert and open a new one, so only the latest is open.
    await resolveAlert(device.id, 'water_status');
    await openAlert(
      device.id,
      'water_status',
      `Water status changed on ${device.device_id}: ${previousStatus} → ${now}`,
      now === 'Check water' ? 'medium' : 'low',
    );
  }
}

// Called on a timer by the server: open an offline alert for every active
// device that hasn't sent anything for longer than the configured timeout.
export async function checkOfflineDevices() {
  const { data: settings, error: sErr } = await db.from('app_settings').select('offline_after_seconds').eq('id', 1).single();
  if (sErr) throw sErr;
  const cutoff = new Date(Date.now() - settings.offline_after_seconds * 1000).toISOString();

  // Only devices that have been seen at least once can go "offline".
  const { data: stale, error } = await db
    .from('devices')
    .select('id, device_id')
    .eq('is_active', true)
    .not('last_seen', 'is', null)
    .lt('last_seen', cutoff);
  if (error) throw error;

  for (const d of stale) {
    await openAlert(d.id, 'offline', `${d.device_id} has not sent data for over ${settings.offline_after_seconds} seconds`, 'medium');
  }
  return stale.length;
}
