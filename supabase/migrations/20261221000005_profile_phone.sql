-- Optional phone number on profiles (used by admin bulk user upload).
alter table public.profiles add column if not exists phone text
  check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$');
