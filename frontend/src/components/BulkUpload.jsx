// Admin: create many customer accounts from a CSV / Excel file.
// Flow: download template → choose file → preview + validation → create → results (+ CSV with temp passwords).
import { useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { readFileRows, mapRows, validateRows, toCsv, saveFile, TEMPLATE_CSV } from '../lib/bulkUsers.js';
import { useAction, ActionButton, FormError, useToast } from './feedback.jsx';

const STATUS_BADGE = { created: 'ok', skipped: 'warn', error: 'bad' };

export default function BulkUpload({ existingEmails, onDone }) {
  const toast = useToast();
  const fileInput = useRef(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState(null);
  const [fileError, setFileError] = useState('');
  const [result, setResult] = useState(null);
  const [savedResults, setSavedResults] = useState(false);

  const ready = rows ? rows.filter((r) => !r.problem) : [];

  async function onFile(e) {
    const file = e.target.files?.[0];
    setFileError(''); setRows(null); setResult(null); setSavedResults(false);
    if (!file) return;
    setFileName(file.name);
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('File is larger than 2 MB.');
      setRows(validateRows(mapRows(await readFileRows(file)), existingEmails));
    } catch (err) {
      setFileError(err.message || 'Could not read this file.');
    }
  }

  function reset() {
    setRows(null); setResult(null); setFileName(''); setFileError(''); setSavedResults(false);
    if (fileInput.current) fileInput.current.value = '';
  }

  const create = useAction(async () => {
    const body = { rows: ready.map((r) => ({ name: r.name, email: r.email, role: r.role || undefined, phone: r.phone || undefined })) };
    const res = await api('/api/admin/users/bulk', { method: 'POST', body });
    // Map API row numbers back to the file's line numbers.
    const results = res.results.map((x) => ({ ...x, line: ready[x.row - 1]?.line ?? x.row }));
    const skippedBefore = rows.filter((r) => r.problem).map((r) => ({ line: r.line, email: r.email, status: 'skipped', message: r.problem }));
    setResult({ summary: res.summary, results: [...results, ...skippedBefore].sort((a, b) => a.line - b.line) });
    onDone?.();
    return `${res.summary.created} user${res.summary.created === 1 ? '' : 's'} created.`;
  });

  function downloadResults() {
    const lines = [['line', 'name', 'email', 'phone', 'status', 'temporary_password', 'message']];
    for (const r of result.results) lines.push([r.line, r.full_name || '', r.email, r.phone || '', r.status, r.password || '', r.message || '']);
    saveFile(`aquasense-users-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(lines));
    setSavedResults(true);
    toast('success', 'Results downloaded. Keep this file private.');
  }

  return (
    <div className="card bulk-card">
      <div className="card-head">
        <div>
          <h3>Bulk upload customers</h3>
          <p className="muted small">CSV or Excel (.xlsx) with columns <b>name, email, role, phone</b>. Only email is required. Up to 500 rows.</p>
        </div>
        <button type="button" className="btn btn-light small" onClick={() => saveFile('aquasense-users-template.csv', TEMPLATE_CSV)}>Download template</button>
      </div>

      {!result && (
        <div className="btn-row">
          <label className="btn small file-btn">
            Choose file
            <input ref={fileInput} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onFile} hidden />
          </label>
          <span className="muted small">{fileName || 'No file chosen'}</span>
          {rows && <button type="button" className="btn btn-light small" onClick={reset}>Clear</button>}
        </div>
      )}
      {fileError && <div className="notice bad" role="alert">{fileError}</div>}

      {rows && !result && (
        <>
          <p className="small bulk-count">
            <b>{ready.length}</b> ready, <b>{rows.length - ready.length}</b> will be skipped.
          </p>
          <div className="table-wrap bulk-table">
            <table>
              <thead><tr><th>Line</th><th>Name</th><th>Email</th><th>Phone</th><th>Check</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line}>
                    <td>{r.line}</td><td>{r.name || '—'}</td><td>{r.email || '—'}</td><td>{r.phone || '—'}</td>
                    <td>{r.problem ? <span className="badge badge-warn">{r.problem}</span> : <span className="badge badge-ok">Ready</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <FormError action={create} />
          <div className="btn-row bulk-actions">
            <ActionButton action={create} type="button" onClick={() => create.run()} busyText="Creating users…" doneText="Created" disabled={!ready.length}>
              Create {ready.length} user{ready.length === 1 ? '' : 's'}
            </ActionButton>
            <span className="muted small">Each user gets a random temporary password. Accounts are always customers.</span>
          </div>
        </>
      )}

      {result && (
        <>
          <div className="notice info">
            <b>{result.summary.created}</b> created, <b>{result.results.filter((r) => r.status === 'skipped').length}</b> skipped, <b>{result.summary.errors}</b> errors.
            {result.summary.created > 0 && <> Download the results now: the temporary passwords are shown <b>only once</b>. Share each password privately; users can change it in Profile.</>}
          </div>
          <div className="table-wrap bulk-table">
            <table>
              <thead><tr><th>Line</th><th>Email</th><th>Result</th><th>Temporary password / reason</th></tr></thead>
              <tbody>
                {result.results.map((r) => (
                  <tr key={`${r.line}-${r.email}`}>
                    <td>{r.line}</td><td>{r.email || '—'}</td>
                    <td><span className={`badge badge-${STATUS_BADGE[r.status]}`}>{r.status}</span></td>
                    <td>{r.password ? <code className="token">{r.password}</code> : null}{r.message ? <span className="muted small"> {r.message}</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="btn-row bulk-actions">
            <button type="button" className="btn small" onClick={downloadResults}>{savedResults ? 'Downloaded ✓' : 'Download results (CSV)'}</button>
            <button type="button" className="btn btn-light small" onClick={reset} disabled={result.summary.created > 0 && !savedResults}
              title={result.summary.created > 0 && !savedResults ? 'Download the results first' : undefined}>Upload another file</button>
          </div>
        </>
      )}
    </div>
  );
}
