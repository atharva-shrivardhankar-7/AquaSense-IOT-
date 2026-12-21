// Helpers for the admin bulk user upload: read CSV/Excel, map columns,
// validate rows (same rules as the API) and build CSV files to download.

export const MAX_ROWS = 500;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RE = /^\+?[0-9 ()-]{7,20}$/;

const HEADER_ALIASES = {
  name: ['name', 'full name', 'full_name', 'fullname', 'customer name'],
  email: ['email', 'e-mail', 'email address', 'mail'],
  role: ['role', 'type'],
  phone: ['phone', 'mobile', 'phone number', 'mobile number', 'contact', 'phone no'],
};

// Minimal RFC 4180 CSV parser (quotes, escaped quotes, CRLF, BOM).
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  const s = text.replace(/^\uFEFF/, '');
  // Delimiter from the header line: comma, or ; / tab (Excel in some locales).
  const head = s.split(/\r?\n/, 1)[0];
  const delim = [',', ';', '\t'].reduce((best, d) => (head.split(d).length > head.split(best).length ? d : best), ',');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else cell += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export async function readFileRows(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt')) return parseCsv(await file.text());
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser'); // loaded only when needed
    return (await readSheet(file)).map((r) => r.map((v) => (v == null ? '' : String(v))));
  }
  throw new Error('Upload a .csv or .xlsx file. For old .xls files, open in Excel and "Save As" .xlsx or CSV.');
}

// Turns raw rows (first row = headers) into [{ line, name, email, role, phone }].
export function mapRows(raw) {
  const nonEmpty = raw.map((r, i) => Object.assign(r, { line: i + 1 })).filter((r) => r.some((c) => String(c).trim() !== ''));
  if (!nonEmpty.length) throw new Error('The file is empty.');
  const headers = nonEmpty[0].map((h) => String(h).trim().toLowerCase());
  const index = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) index[key] = headers.findIndex((h) => aliases.includes(h));
  if (index.email < 0) throw new Error('No "email" column found. Use the template: name, email, role, phone.');
  const lines = nonEmpty.slice(1);
  if (!lines.length) throw new Error('The file has headers but no rows.');
  if (lines.length > MAX_ROWS) throw new Error(`At most ${MAX_ROWS} rows per upload (this file has ${lines.length}).`);
  const get = (r, k) => (index[k] >= 0 ? String(r[index[k]] ?? '').trim() : '');
  return lines.map((r) => ({ line: r.line, name: get(r, 'name'), email: get(r, 'email').toLowerCase(), role: get(r, 'role'), phone: get(r, 'phone') }));
}

// Adds { problem } to each row: null when ready, or the reason it will be skipped.
export function validateRows(rows, existingEmails) {
  const seen = new Set();
  return rows.map((r) => {
    let problem = null;
    if (!EMAIL_RE.test(r.email)) problem = 'Invalid email';
    else if (existingEmails.has(r.email)) problem = 'Already a user';
    else if (seen.has(r.email)) problem = 'Duplicate in file';
    else if (r.name.length > 100) problem = 'Name too long';
    else if (r.role && r.role.toLowerCase() !== 'customer') problem = 'Role must be customer';
    else if (r.phone && !PHONE_RE.test(r.phone)) problem = 'Invalid phone';
    if (EMAIL_RE.test(r.email)) seen.add(r.email);
    return { ...r, problem };
  });
}

function csvCell(v) {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows) {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function saveFile(name, text) {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const TEMPLATE_CSV = toCsv([
  ['name', 'email', 'role', 'phone'],
  ['Rahul Sharma', 'rahul@example.com', 'customer', '+91 98765 43210'],
  ['Priya Patil', 'priya@example.com', 'customer', ''],
]);
