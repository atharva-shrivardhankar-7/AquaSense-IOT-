import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { api } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { PageHeader } from '../../components/ui.jsx';
import { useAction, ActionButton, FormError } from '../../components/feedback.jsx';
import { formatTime } from '../../components/format.js';
import { useApi } from '../../lib/useApi.js';

// Public Telegram bot username (not a secret). Override with VITE_TELEGRAM_BOT_USERNAME.
const BOT = (import.meta.env.VITE_TELEGRAM_BOT_USERNAME || 'WaterAq_Bot').replace(/^@/, '');
const BOT_URL = `https://t.me/${BOT}`;

export default function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.full_name);
  const [pw, setPw] = useState('');
  const [chatId, setChatId] = useState(user.telegram_chat_id || '');
  const me = useApi('/api/me');
  const telegramOn = me.data?.telegram_enabled;

  const nameAction = useAction(async () => {
    const { user: u } = await api('/api/me', { method: 'PATCH', body: { full_name: name } });
    setUser(u);
    return 'Name saved.';
  });

  const passwordAction = useAction(async () => {
    if (pw.length < 8) throw new Error('Password must be at least 8 characters.');
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) throw error;
    setPw('');
    return 'Password changed.';
  });

  const telegramAction = useAction(async () => {
    const { user: u } = await api('/api/me', { method: 'PATCH', body: { telegram_chat_id: chatId.trim() || null } });
    setUser(u);
    return u.telegram_chat_id ? 'Telegram chat ID saved. Press "Send test message" to check it.' : 'Telegram alerts turned off.';
  });

  const testAction = useAction(async () => {
    await api('/api/me/telegram-test', { method: 'POST' });
    return 'Test message sent. Check Telegram.';
  });

  return (
    <>
      <PageHeader title="Profile" />
      <div className="grid two">
        <form className="card form-card" onSubmit={nameAction.submit}>
          <h3>Account</h3>
          <label>Full name<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></label>
          <label>Email<input className="input" value={user.email} readOnly /></label>
          <label>Role<input className="input" value={user.role} readOnly /></label>
          <label>Member since<input className="input" value={formatTime(user.created_at)} readOnly /></label>
          <FormError action={nameAction} />
          <ActionButton action={nameAction}>Save name</ActionButton>
        </form>
        <form className="card form-card" onSubmit={passwordAction.submit}>
          <h3>Change password</h3>
          <label>New password<input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          <FormError action={passwordAction} />
          <ActionButton action={passwordAction} busyText="Changing…" doneText="Password changed">Change password</ActionButton>
        </form>
        <form className="card form-card" onSubmit={telegramAction.submit}>
          <h3>Telegram alerts</h3>
          {me.data && !telegramOn && (
            <div className="notice warn small">Telegram is not switched on for this server yet. Ask your administrator.</div>
          )}
          <a className="tg-bot" href={BOT_URL} target="_blank" rel="noreferrer">
            <span className="tg-ico" aria-hidden="true">✈</span>
            <span className="tg-text"><strong>@{BOT}</strong><span className="muted small">AquaSense alerts bot</span></span>
            <span className="btn small">Open bot</span>
          </a>
          <ol className="muted small steps">
            <li>Open our bot <a href={BOT_URL} target="_blank" rel="noreferrer">@{BOT}</a> in Telegram and press <strong>Start</strong>.</li>
            <li>Open <a href="https://t.me/userinfobot" target="_blank" rel="noreferrer">@userinfobot</a>, press Start, and copy the number shown as your <strong>Id</strong>.</li>
            <li>Paste it below and save. Leave it empty to stop Telegram alerts.</li>
          </ol>
          <label>Telegram chat ID<input className="input" inputMode="numeric" placeholder="123456789" value={chatId} onChange={(e) => setChatId(e.target.value)} /></label>
          <div className="btn-row">
            <ActionButton action={telegramAction}>Save</ActionButton>
            <ActionButton action={testAction} className="btn btn-light" type="button" onClick={() => testAction.run()}
              busyText="Sending…" doneText="Sent" disabled={!user.telegram_chat_id || !telegramOn}>Send test message</ActionButton>
          </div>
          <FormError action={telegramAction} />
          <FormError action={testAction} />
          <p className="muted small">You will get a message when a device goes offline, a sensor reports an error, or the water status changes.</p>
        </form>
      </div>
    </>
  );
}
