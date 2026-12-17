import { createApp } from './app.js';
import { config } from './config.js';
import { checkOfflineDevices } from './lib/alerts.js';

const app = createApp();
app.listen(config.port, () => {
  console.log(`AquaSense API listening on http://localhost:${config.port}`);
});

// Periodically open "offline" alerts for devices that stopped sending.
setInterval(() => {
  checkOfflineDevices().catch((e) => console.error('offline check failed:', e.message));
}, config.offlineCheckIntervalSeconds * 1000);
