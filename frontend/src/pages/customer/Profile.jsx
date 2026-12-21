import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { api } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { PageHeader, ErrorBox } from '../../components/ui.jsx';
import { formatTime } from '../../components/format.js';
import { useApi } from '../../lib/useApi.js';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.full_name);
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState(null);
  const [chatId, setChatId] = useState(user.telegram_chat_id || '');
  const me = useApi('/api/me');
  const telegramOn = me.data?.telegram_enabled;

  async function saveTelegram(e) {
    e.preventDefault();
    setMsg('');
    setErr(null);
    try {
      const { user: u } = await api('/api/me', { method: 'PATCH', body: { telegram_chat_id: chatId.trim() || null } });
      setUser(u);
      setMsg(u.telegram_chat_id ? 'Telegram chat ID saved. Press "Send test message" to check it.' : 'Telegram alerts turned off.');
    } catch (e2) {
      setErr(e2);
    }
  }

  async function testTelegram() {
    setMsg('');
    setErr(null);
    try {
      await api('/api/me/telegram-test', { method: 'POST' });
      setMsg('Test message sent. Check Telegram.');
    } catch (e2) {
      setErr(e2);
    }
  }

  async function saveName(e) {
    e.preventDefault();
    setMsg('');
    setErr(null);
    try {
      const { user: u } = await api('/api/me', { method: 'PATCH', body: { full_name: name } });
      setUser(u);
      setMsg('Name saved.');
    } catch (e2) {
      setErr(e2);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setMsg('');
    setErr(null);
    if (pw.length < 8) return setErr(new Error('Password must be at least 8 characters.'));
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return setErr(error);
    setPw('');
    setMsg('Password changed.');
  }

  return (
    <>
      <PageHeader title="Profile" />
      {msg && <div className="notice info" role="status">{msg}</div>}
      <ErrorBox error={err} />
      <div className="grid two">
        <form className="card form-card" onSubmit={saveName}>
          <h3>Account</h3>
          <label>Full name<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></label>
          <label>Email<input className="input" value={user.email} readOnly /></label>
          <label>Role<input className="input" value={user.role} readOnly /></label>
          <label>Member since<input className="input" value={formatTime(user.created_at)} readOnly /></label>
          <button className="btn" type="submit">Save name</button>
        </form>
        <form className="card form-card" onSubmit={changePassword}>
          <h3>Change password</h3>
          <label>New password<input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          <button className="btn" type="submit">Change password</button>
        </form>
        <form className="card form-card" onSubmit={saveTelegram}>
          <h3>Telegram alerts</h3>
          {me.data && !telegramOn && (
            <div className="notice warn small">Telegram is not switched on for this server yet. Ask your administrator.</div>
          )}
          <ol className="muted small steps">
            <li>In Telegram, open the AquaSense bot and press <strong>Start</strong> (ask your administrator for the bot name).</li>
            <li>Open <strong>@userinfobot</strong>, press Start, and copy the number shown as your <strong>Id</strong>.</li>
            <li>Paste it below and save. Leave it empty to stop Telegram alerts.</li>
          </ol>
          <label>Telegram chat ID<input className="input" inputMode="numeric" placeholder="123456789" value={chatId} onChange={(e) => setChatId(e.target.value)} /></label>
          <div className="btn-row">
            <button className="btn" type="submit">Save</button>
            <button className="btn btn-light" type="button" onClick={testTelegram} disabled={!user.telegram_chat_id || !telegramOn}>Send test message</button>
          </div>
          <p className="muted small">You will get a message when a device goes offline, a sensor reports an error, or the water status changes.</p>
        </form>
      </div>
    </>
  );
}
