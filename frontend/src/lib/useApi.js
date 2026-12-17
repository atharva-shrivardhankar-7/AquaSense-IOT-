import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

// Loads data from the API.
//   const { data, error, loading, reload } = useApi('/api/devices', { interval: 2000 });
// - `interval` (ms): poll while the browser tab is visible. Omit for one-time load.
// - Keeps showing the last good data if a refresh fails, and reports the error.
// - Pass path = null to skip loading.
export function useApi(path, { interval } = {}) {
  // `forPath` remembers which path the data belongs to, so switching device
  // never briefly shows the previous device's data.
  const [state, setState] = useState({ forPath: null, data: null, error: null });
  const inFlight = useRef(null);

  const load = useCallback(async () => {
    if (!path || inFlight.current === path) return; // skip if this path is already loading
    inFlight.current = path;
    try {
      const data = await api(path);
      setState({ forPath: path, data, error: null });
    } catch (error) {
      setState((s) => ({ forPath: path, data: s.forPath === path ? s.data : null, error }));
    } finally {
      if (inFlight.current === path) inFlight.current = null;
    }
  }, [path]);

  useEffect(() => {
    if (!path) return undefined;
    let timer;
    const start = () => {
      load();
      if (interval) timer = setInterval(() => { if (!document.hidden) load(); }, interval);
    };
    // Kick off on the next tick so setState isn't called synchronously in the effect.
    const t0 = setTimeout(start, 0);
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(t0);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [path, interval, load]);

  const current = state.forPath === path;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: !!path && !current,
    reload: load,
  };
}

// True while the browser reports no network connection.
export function useOnline() {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
