// POST /api/readings — called by the ESP32.
//
// Headers:  Authorization: Bearer <device token>
//           Content-Type: application/json
// Body:     { "device_id": "AQ-001", "temperature": 25.4, "tds": 312, "ec": 624, "sensor_error": null }
//
// Invalid measurements must be sent as null with a sensor_error code,
// never as 0.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../supabase.js';
import { config } from '../config.js';
import { tokenMatches } from '../lib/deviceToken.js';
import { validateReading, waterStatus } from '../lib/readings.js';
import { evaluateReadingAlerts } from '../lib/alerts.js';
import { asyncRoute, check, getSettings } from '../lib/helpers.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: config.readingsRateLimitPerMin,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Slow down the upload interval.' },
});

router.post(
  '/readings',
  limiter,
  asyncRoute(async (req, res) => {
    // 1. Validate the JSON body.
    const result = validateReading(req.body);
    if (!result.ok) return res.status(400).json({ error: result.error });
    const reading = result.value;

    // 2. Authenticate the device by its token. Same message for "unknown
    //    device" and "wrong token" so attackers can't discover device IDs.
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'Missing device token.' });

    const { data: device, error } = await db
      .from('devices')
      .select('id, device_id, device_token_hash, is_active')
      .eq('device_id', reading.device_id)
      .maybeSingle();
    if (error) throw error;
    if (!device || !tokenMatches(token, device.device_token_hash)) {
      return res.status(401).json({ error: 'Unknown device or invalid token.' });
    }
    if (!device.is_active) return res.status(403).json({ error: 'Device is deactivated.' });

    // 3. Work out water status from the configurable thresholds.
    const settings = await getSettings();
    const status = waterStatus(reading, settings);

    const previous = check(
      await db.from('readings').select('water_status').eq('device_id', device.id)
        .order('created_at', { ascending: false }).limit(1),
    );

    // 4. Save the reading and update last_seen.
    const saved = check(
      await db.from('readings').insert({
        device_id: device.id,
        temperature: reading.temperature,
        tds: reading.tds,
        ec: reading.ec,
        sensor_error: reading.sensor_error,
        water_status: status,
      }).select('id, created_at').single(),
    );
    check(await db.from('devices').update({ last_seen: saved.created_at }).eq('id', device.id));

    // 5. Alerts. A failure here must not make the device resend the reading.
    try {
      await evaluateReadingAlerts(device, { ...reading, water_status: status }, previous[0]?.water_status ?? null);
    } catch (e) {
      console.error('alert evaluation failed:', e.message);
    }

    res.status(201).json({ ok: true, id: saved.id, water_status: status, created_at: saved.created_at });
  }),
);

export default router;
