-- The SONA survey block gained the human recordings (one per focus condition they exist for:
-- broad, molly, mailed, melon), so it is 54 clips instead of 50: trial_index runs 0..53.
alter table public.sona_responses drop constraint if exists sona_responses_trial_index_check;
alter table public.sona_responses
  add constraint sona_responses_trial_index_check check (trial_index between 0 and 53);
