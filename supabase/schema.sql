-- ChessClass MVP database.
-- This starter schema allows anyone with the session code to read/write a room.
-- Use private authentication and stricter policies before using it with sensitive data.

create table if not exists public.chess_sessions (
  code text primary key,
  title text not null default 'Chess exercise',
  start_fen text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.student_boards (
  id uuid primary key default gen_random_uuid(),
  session_code text not null references public.chess_sessions(code) on delete cascade,
  student_name text not null,
  student_key text not null,
  fen text not null,
  pgn text not null default '',
  move_list jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique(session_code, student_key)
);

alter table public.chess_sessions enable row level security;
alter table public.student_boards enable row level security;

-- Open MVP policies. Anyone using the anon key can access records.
-- The random session code acts as a basic room identifier, not strong security.
create policy "MVP sessions readable" on public.chess_sessions
  for select to anon, authenticated using (true);
create policy "MVP sessions insertable" on public.chess_sessions
  for insert to anon, authenticated with check (true);

create policy "MVP boards readable" on public.student_boards
  for select to anon, authenticated using (true);
create policy "MVP boards insertable" on public.student_boards
  for insert to anon, authenticated with check (true);
create policy "MVP boards updateable" on public.student_boards
  for update to anon, authenticated using (true) with check (true);

-- Enable Realtime for the student board table in the Supabase dashboard if it is not enabled.
alter publication supabase_realtime add table public.student_boards;
