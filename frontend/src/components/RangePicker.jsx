import { useState } from 'react';
import { makeRange } from './format.js';

// Daily / weekly / monthly / custom range selector.
// Calls onChange({ from, to }) with fixed ISO strings.
export default function RangePicker({ onChange }) {
  const [preset, setPreset] = useState('day');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');

  function choose(p) {
    setPreset(p);
    setError('');
    if (p !== 'custom') onChange(makeRange(p));
  }

  function applyCustom() {
    const r = makeRange('custom', from, to);
    if (!r) return setError('Choose a start date before the end date.');
    setError('');
    onChange(r);
  }

  return (
    <div className="range-picker">
      <div className="tabs" role="group" aria-label="Date range">
        {[['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly'], ['custom', 'Custom']].map(([k, label]) => (
          <button key={k} type="button" className={preset === k ? 'active' : ''} onClick={() => choose(k)}>{label}</button>
        ))}
      </div>
      {preset === 'custom' && (
        <div className="btn-row">
          <input className="input" type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input className="input" type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} />
          <button type="button" className="btn" onClick={applyCustom}>Apply</button>
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
    </div>
  );
}
