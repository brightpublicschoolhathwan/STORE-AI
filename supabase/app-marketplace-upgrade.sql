-- STORE AI: upgrade existing game listings into a general app marketplace.
-- Run this once in Supabase SQL Editor after the original schema.sql.

alter table public.games
  add column if not exists short_description text not null default '',
  add column if not exists features text not null default '',
  add column if not exists age_rating text not null default 'Not specified',
  add column if not exists content_rating text not null default 'Not rated',
  add column if not exists permissions text not null default '',
  add column if not exists privacy_policy_url text,
  add column if not exists data_safety text not null default '',
  add column if not exists icon_image_url text,
  add column if not exists screenshots jsonb not null default '[]'::jsonb;

-- Keep the upload bucket private. Accept Android APK and AAB files.
update storage.buckets
set public = false,
    file_size_limit = 104857600,
    allowed_mime_types = array[
      'application/vnd.android.package-archive',
      'application/octet-stream'
    ]
where id = 'game-builds';

-- Existing RLS/storage policies remain in place. Never expose the service_role key.
