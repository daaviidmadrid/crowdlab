begin;

create table public.observations (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_name text not null,
  session_id uuid not null,
  observed_at timestamptz not null,
  created_at timestamptz not null default now(),
  reaction_type text not null check (reaction_type in (
    'Applause', 'Cheering', 'Standing ovation', 'Chanting', 'Booing', 'Whistling',
    'Laughter', 'Silence / Neutral', 'Crowd movement', 'Other'
  )),
  intensity integer check (intensity between 1 and 5),
  sector text not null check (sector in ('Left', 'Central', 'Right', 'Entire crowd', 'Unknown')),
  participation text not null check (participation in (
    'Less than 10%', '10–25%', '25–50%', '50–75%', 'More than 75%', 'Unknown'
  )),
  context text not null check (context in (
    'Point finished', 'Game finished', 'Set finished', 'Match finished', 'Player entrance',
    'Referee decision', 'Music', 'Announcer', 'Sponsor activation', 'Break', 'Unknown'
  )),
  confidence text not null check (confidence in ('Low', 'Medium', 'High')),
  observation_type text not null check (observation_type in ('event', 'scheduled')),
  duration_seconds numeric,
  reaction_started_at timestamptz,
  reaction_ended_at timestamptz,
  match_label text,
  notes text,
  is_test boolean not null,
  constraint neutral_without_measurements check (
    reaction_type <> 'Silence / Neutral' or (intensity is null and participation = 'Unknown')
  ),
  constraint valid_reaction_duration check (
    (reaction_ended_at is null and duration_seconds is null)
    or (
      reaction_started_at is not null and reaction_ended_at is not null and
      duration_seconds is not null and duration_seconds >= 0 and
      reaction_ended_at >= reaction_started_at and
      duration_seconds = extract(epoch from (reaction_ended_at - reaction_started_at))
    )
  )
);

create index observations_user_observed_at_idx
  on public.observations (user_id, observed_at desc);

alter table public.observations enable row level security;

revoke all on public.observations from public, anon, authenticated;
grant usage on schema public to authenticated;
grant select, delete on public.observations to authenticated;
grant insert (
  id, user_id, event_name, session_id, observed_at, reaction_type, intensity, sector,
  participation, context, confidence, observation_type, duration_seconds, reaction_started_at,
  reaction_ended_at, match_label, notes, is_test
) on public.observations to authenticated;
grant update (
  id, user_id, event_name, session_id, observed_at, reaction_type, intensity, sector,
  participation, context, confidence, observation_type, duration_seconds, reaction_started_at,
  reaction_ended_at, match_label, notes, is_test
) on public.observations to authenticated;

create policy observations_select_own on public.observations
  for select to authenticated using ((select auth.uid()) = user_id);
create policy observations_insert_own on public.observations
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy observations_update_own on public.observations
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy observations_delete_own on public.observations
  for delete to authenticated using ((select auth.uid()) = user_id);

commit;
