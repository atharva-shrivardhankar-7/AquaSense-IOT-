// CSV and PDF report generation for readings.
import PDFDocument from 'pdfkit';

const COLUMNS = ['created_at', 'temperature', 'tds', 'ec', 'water_status', 'sensor_error'];

function csvCell(v) {
  if (v === null || v === undefined) return '';
  const s = String(v);
  // Quote cells with commas/quotes/newlines; neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function readingsToCsv(device, rows) {
  const header = ['device_id', ...COLUMNS].join(',');
  const lines = rows.map((r) => [device.device_id, ...COLUMNS.map((c) => r[c])].map(csvCell).join(','));
  return [header, ...lines].join('\n') + '\n';
}

// min / avg / max over valid (non-null) values only.
export function summarize(rows, key) {
  const vals = rows.map((r) => r[key]).filter((v) => v !== null && v !== undefined).map(Number);
  if (!vals.length) return { min: null, avg: null, max: null, count: 0 };
  const sum = vals.reduce((a, b) => a + b, 0);
  return { min: Math.min(...vals), avg: +(sum / vals.length).toFixed(2), max: Math.max(...vals), count: vals.length };
}

// Streams a simple PDF report into `res`.
export function readingsToPdf(res, device, rows, range) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  doc.pipe(res);

  doc.fontSize(18).text('AquaSense — Water Quality Report');
  doc.moveDown(0.3).fontSize(10).fillColor('#555')
    .text(`Device: ${device.device_id} (${device.device_name})`)
    .text(`Period: ${range.from} to ${range.to}`)
    .text(`Generated: ${new Date().toISOString()}`)
    .text(`Readings: ${rows.length}${rows.length >= range.limit ? ` (limited to ${range.limit})` : ''}`);
  doc.moveDown().fillColor('#000');

  const errors = rows.filter((r) => r.sensor_error).length;
  doc.fontSize(12).text('Summary (valid values only)');
  doc.fontSize(10);
  for (const [label, key, unit] of [['Temperature', 'temperature', '°C'], ['TDS', 'tds', 'ppm'], ['EC', 'ec', 'µS/cm']]) {
    const s = summarize(rows, key);
    doc.text(s.count ? `${label}: min ${s.min} / avg ${s.avg} / max ${s.max} ${unit}  (${s.count} values)` : `${label}: no valid values`);
  }
  doc.text(`Readings with sensor errors: ${errors}`);
  doc.moveDown(0.5).fontSize(8).fillColor('#a16207')
    .text('TDS/EC accuracy depends on sensor calibration. Thresholds are configurable examples, not validated limits.');
  doc.fillColor('#000').moveDown();

  // Table (most recent first, up to 300 rows to keep the file small).
  doc.fontSize(12).text('Readings');
  doc.fontSize(8);
  const x = [40, 170, 230, 280, 340, 420];
  const head = ['Time (UTC)', 'Temp °C', 'TDS', 'EC', 'Status', 'Error'];
  let y = doc.y + 4;
  head.forEach((h, i) => doc.text(h, x[i], y));
  y += 12;
  for (const r of rows.slice(0, 300)) {
    if (y > 790) {
      doc.addPage();
      y = 40;
    }
    const cells = [r.created_at.replace('T', ' ').slice(0, 19), r.temperature ?? '—', r.tds ?? '—', r.ec ?? '—', r.water_status, r.sensor_error ?? ''];
    cells.forEach((c, i) => doc.text(String(c), x[i], y, { lineBreak: false }));
    y += 11;
  }
  if (rows.length > 300) doc.text(`… ${rows.length - 300} more rows in the CSV export.`, 40, y + 4);
  doc.end();
}
