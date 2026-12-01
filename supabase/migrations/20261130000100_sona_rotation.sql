-- Counterbalanced takes for the SONA survey. Each non-debug session draws the next number from
-- sona_rotation_seq; the survey uses it to pick which take of each model × condition the
-- participant hears (a Latin-square rotation), so every take is heard equally often across
-- participants. Debug sessions do not draw a number, so testing never shifts the rotation.
create sequence public.sona_rotation_seq as bigint minvalue 0 start with 0;

alter table public.sona_sessions add column rotation bigint;

-- Not security definer: runs as the caller (only service_role may call it).
create function public.sona_next_rotation()
returns bigint language sql set search_path = '' as $$
  select nextval('public.sona_rotation_seq')
$$;

revoke all on sequence public.sona_rotation_seq from public, anon, authenticated;
grant usage on sequence public.sona_rotation_seq to service_role;
revoke all on function public.sona_next_rotation() from public, anon, authenticated;
grant execute on function public.sona_next_rotation() to service_role;
