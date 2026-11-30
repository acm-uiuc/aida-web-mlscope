begin;

-- Keep application data out of the browser-facing Supabase Data API.
create schema if not exists sigaida;
revoke all on schema sigaida from public, anon, authenticated;

create table if not exists sigaida.moderators (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table if not exists sigaida.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  semester text not null,
  contributors text[] not null default '{}',
  demo_url text,
  github_url text,
  website_url text,
  writeup jsonb not null,
  published boolean not null default false,
  join_code text unique not null,
  version integer not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists sigaida.project_members (
  project_id uuid references sigaida.projects(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  primary key (project_id, user_id)
);

create index if not exists project_members_user_idx on sigaida.project_members(user_id);

alter table sigaida.moderators enable row level security;
alter table sigaida.projects enable row level security;
alter table sigaida.project_members enable row level security;

-- FastAPI handles all image reads and writes. Keep this bucket private.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-images', 'project-images', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

commit;
