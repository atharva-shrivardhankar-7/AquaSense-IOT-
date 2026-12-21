-- Telegram alerts: each user can save their own Telegram chat ID.
-- Only the API (service_role) writes it; users change it via PATCH /api/me.
alter table public.profiles
  add column telegram_chat_id text
  check (telegram_chat_id is null or telegram_chat_id ~ '^-?[0-9]{1,20}$');
