// Telegram alert messages.
// Set TELEGRAM_BOT_TOKEN on the server (from @BotFather). If it is not set,
// Telegram is simply switched off and nothing is sent.
// The token is never logged.
const API_BASE = process.env.TELEGRAM_API_BASE || 'https://api.telegram.org'; // overridable for tests

export function telegramEnabled() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN);
}

// Sends one message. Never throws: an alert must not break a reading upload.
// Returns { ok: true } or { ok: false, error }.
export async function sendTelegram(chatId, text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, error: 'Telegram is not configured on the server.' };
  if (!chatId) return { ok: false, error: 'No Telegram chat ID saved.' };
  try {
    const res = await fetch(`${API_BASE}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return { ok: true };
    const body = await res.json().catch(() => ({}));
    // Telegram's own description, e.g. "Bad Request: chat not found".
    return { ok: false, error: body.description || `Telegram error ${res.status}` };
  } catch (e) {
    return { ok: false, error: e.name === 'TimeoutError' ? 'Telegram did not respond.' : 'Could not reach Telegram.' };
  }
}
