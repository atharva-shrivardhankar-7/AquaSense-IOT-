// Builds the Express app (kept separate from server.js so tests can import it).
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { db } from './supabase.js';
import readingsRouter from './routes/readings.js';
import userRouter from './routes/user.js';
import adminRouter from './routes/admin.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // correct client IP behind Render/Railway/NGINX (for rate limiting)

  app.use(cors({ origin: config.corsOrigins }));
  // Readings are tiny, so bodies are capped at 4 KB. Only the admin bulk
  // user upload (up to 500 rows) gets a bigger limit.
  const smallJson = express.json({ limit: '4kb' });
  const bulkJson = express.json({ limit: '200kb' });
  app.use((req, res, next) => (req.path === '/api/admin/users/bulk' ? bulkJson : smallJson)(req, res, next));

  // Basic security headers.
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.get('/api/health', async (req, res) => {
    const { error } = await db.from('app_settings').select('id').limit(1);
    res.status(error ? 503 : 200).json({ status: error ? 'degraded' : 'ok', database: error ? 'unreachable' : 'ok', time: new Date().toISOString() });
  });

  app.use('/api', readingsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', userRouter);

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

  // Error handler: clear JSON, no stack traces or secrets to the client.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large.' });
    if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
    console.error(`[${req.method} ${req.path}]`, err.message || err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  });

  return app;
}
