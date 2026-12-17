import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase, configMissing } from '../lib/supabase.js';
import { api } from '../lib/api.js';

const AuthContext = createContext(null);

// Holds the logged-in user's profile. The role comes from our API
// (which reads it from the database), never from the browser.
export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: !configMissing, user: null, error: null });

  const loadProfile = useCallback(async () => {
    try {
      const { user } = await api('/api/me');
      setState({ loading: false, user, error: null });
      return user;
    } catch (error) {
      setState({ loading: false, user: null, error });
      return null;
    }
  }, []);

  useEffect(() => {
    if (configMissing) return undefined;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) loadProfile();
      else setState({ loading: false, user: null, error: null });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setState({ loading: false, user: null, error: null });
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  async function login(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message);
    const user = await loadProfile();
    if (!user) {
      await supabase.auth.signOut();
      throw new Error('Logged in, but the server could not load your profile. Is the API running?');
    }
    api('/api/me/login-event', { method: 'POST' }).catch(() => {});
    return user;
  }

  async function logout() {
    await supabase.auth.signOut();
    setState({ loading: false, user: null, error: null });
  }

  return (
    <AuthContext.Provider value={{ ...state, login, logout, setUser: (user) => setState((s) => ({ ...s, user })) }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
