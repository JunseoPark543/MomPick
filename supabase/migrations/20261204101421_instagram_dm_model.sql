alter table public.instagram_dm_settings
  add column model text not null default 'gemini-3.5-flash-lite'
  check (model in ('gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'));

-- A model can be saved before the reply instructions are ready.
alter table public.instagram_dm_settings drop constraint instagram_dm_settings_check;
