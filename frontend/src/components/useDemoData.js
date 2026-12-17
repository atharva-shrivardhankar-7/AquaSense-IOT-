import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

// Simulates loading demo data so loading and empty states can be tested.
// Add ?demo=empty to any page URL to see its empty state.
// Add ?demo=slow to keep the loading state visible for 3 seconds.
// Phase 4 will replace this with real API calls.
export function useDemoData(getData) {
  const { search } = useLocation();
  const mode = new URLSearchParams(search).get('demo');
  const [state, setState] = useState({ loading: true, data: null });

  // The page is re-mounted on every navigation (see Layout), so state
  // starts as loading each time; no reset needed inside the effect.
  useEffect(() => {
    const delay = mode === 'slow' ? 3000 : 350;
    const timer = setTimeout(() => {
      const data = getData();
      const empty = Array.isArray(data) ? [] : null;
      setState({ loading: false, data: mode === 'empty' ? empty : data });
    }, delay);
    return () => clearTimeout(timer);
    // getData is defined inline by pages; re-run only when mode changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return state;
}
