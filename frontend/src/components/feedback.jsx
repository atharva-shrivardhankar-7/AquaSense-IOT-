// Save/submit feedback: toasts + a button that shows Saving… → Saved ✓ / Failed.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Icon from './icons.jsx';

const ToastContext = createContext(null);
let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback((type, text) => {
    const id = nextId++;
    setToasts((t) => [...t.slice(-3), { id, type, text }]);
    setTimeout(() => dismiss(id), type === 'error' ? 6000 : 3500);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`} role={t.type === 'error' ? 'alert' : 'status'}>
            <span className="toast-ico">{t.type === 'error' ? '!' : '✓'}</span>
            <span className="toast-text">{t.text}</span>
            <button type="button" className="toast-x" aria-label="Close" onClick={() => dismiss(t.id)}>×</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return useContext(ToastContext) || (() => {});
}

// Wraps an async action. status: idle → busy → done (2.5 s) → idle, or error.
// `fn` may return a string: it is shown as the success toast.
// eslint-disable-next-line react-refresh/only-export-components
export function useAction(fn, { success } = {}) {
  const toast = useToast();
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const busy = useRef(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const run = useCallback(async (...args) => {
    if (busy.current) return; // ignore double clicks while saving
    busy.current = true;
    clearTimeout(timer.current);
    setError(null);
    setStatus('busy');
    try {
      const result = await fn(...args);
      setStatus('done');
      const text = typeof result === 'string' ? result : success;
      if (text) toast('success', text);
      timer.current = setTimeout(() => setStatus('idle'), 2500);
    } catch (e) {
      setError(e);
      setStatus('error');
      toast('error', e.message || String(e));
      timer.current = setTimeout(() => setStatus('idle'), 3000);
    } finally {
      busy.current = false;
    }
  }, [fn, success, toast]);

  // For <form onSubmit={action.submit}>
  const submit = useCallback((e) => { e.preventDefault(); run(); }, [run]);
  return { run, submit, status, error, reset: () => { setStatus('idle'); setError(null); } };
}

// Button that reflects an action's status.
export function ActionButton({ action, children, busyText = 'Saving…', doneText = 'Saved', className = 'btn', type = 'submit', onClick, disabled }) {
  const { status } = action;
  return (
    <button type={type} className={`${className} action-btn is-${status}`} onClick={onClick}
      disabled={disabled || status === 'busy'} data-status={status}>
      {status === 'busy' && <><span className={`spinner ${className.includes('btn-light') ? '' : 'light'}`} /> {busyText}</>}
      {status === 'done' && <><Icon name="check" size={16} /> {doneText}</>}
      {status === 'error' && <>Failed, try again</>}
      {status === 'idle' && children}
    </button>
  );
}

// Inline error under a form (stays until the next attempt).
export function FormError({ action }) {
  if (!action.error) return null;
  return <div className="form-error" role="alert">{action.error.message || String(action.error)}</div>;
}
