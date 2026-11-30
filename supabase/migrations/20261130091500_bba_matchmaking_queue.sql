-- Matchmaking queue: up to 16 real accounts, then bots fill after 60 seconds.
create table if not exists public.bba_matches (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'started',
  real_players integer not null,
  bot_players integer not null,
  created_at timestamptz not null default now()
);
create table if not exists public.bba_match_players (
  match_id uuid not null references public.bba_matches(id) on delete cascade,
  player_id uuid not null references public.bba_players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(match_id, player_id),
  unique(player_id)
);
create table if not exists public.bba_matchmaking_queue (
  player_id uuid primary key references public.bba_players(id) on delete cascade,
  queued_at timestamptz not null default now()
);
alter table public.bba_matches enable row level security;
alter table public.bba_match_players enable row level security;
alter table public.bba_matchmaking_queue enable row level security;
revoke all on public.bba_matches, public.bba_match_players, public.bba_matchmaking_queue from anon, authenticated;

create or replace function public.bba_join_queue(p_token text)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_id uuid; v_count integer;
begin
 select player_id into v_id from public.bba_sessions
 where token_hash=encode(digest(p_token,'sha256'),'hex') and expires_at>now();
 if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 if exists(select 1 from public.bba_match_players where player_id=v_id) then
   delete from public.bba_match_players where player_id=v_id;
 end if;
 insert into public.bba_matchmaking_queue(player_id) values(v_id)
 on conflict(player_id) do nothing;
 select count(*) into v_count from public.bba_matchmaking_queue;
 return jsonb_build_object('status','waiting','players',v_count,'capacity',16);
end $$;

create or replace function public.bba_queue_status(p_token text)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
 v_id uuid; v_match uuid; v_count integer; v_oldest timestamptz;
 v_bots integer; v_seconds integer;
begin
 select player_id into v_id from public.bba_sessions
 where token_hash=encode(digest(p_token,'sha256'),'hex') and expires_at>now();
 if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 perform pg_advisory_xact_lock(hashtext('bba_matchmaking_global'));
 select match_id into v_match from public.bba_match_players where player_id=v_id;
 if v_match is not null then
   select real_players,bot_players into v_count,v_bots from public.bba_matches where id=v_match;
   return jsonb_build_object('status','matched','match_id',v_match,'players',v_count,'bots',v_bots,'capacity',16);
 end if;
 if not exists(select 1 from public.bba_matchmaking_queue where player_id=v_id) then
   return jsonb_build_object('status','idle','players',0,'capacity',16);
 end if;
 select count(*),min(queued_at) into v_count,v_oldest from public.bba_matchmaking_queue;
 v_seconds:=greatest(0,floor(extract(epoch from (now()-v_oldest)))::integer);
 if v_count>=16 or v_seconds>=60 then
   with picked as (
     select player_id from public.bba_matchmaking_queue order by queued_at limit 16
   ), made as (
     insert into public.bba_matches(real_players,bot_players)
     select count(*),16-count(*) from picked returning id
   )
   insert into public.bba_match_players(match_id,player_id)
   select made.id,picked.player_id from made cross join picked;
   delete from public.bba_matchmaking_queue where player_id in
     (select player_id from public.bba_match_players where match_id =
       (select id from public.bba_matches order by created_at desc limit 1));
   select match_id into v_match from public.bba_match_players where player_id=v_id;
   if v_match is not null then
     select real_players,bot_players into v_count,v_bots from public.bba_matches where id=v_match;
     return jsonb_build_object('status','matched','match_id',v_match,'players',v_count,'bots',v_bots,'capacity',16);
   end if;
 end if;
 return jsonb_build_object('status','waiting','players',v_count,'capacity',16,'seconds_waited',v_seconds);
end $$;

create or replace function public.bba_leave_queue(p_token text)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_id uuid;
begin
 select player_id into v_id from public.bba_sessions
 where token_hash=encode(digest(p_token,'sha256'),'hex') and expires_at>now();
 if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 delete from public.bba_matchmaking_queue where player_id=v_id;
 return jsonb_build_object('status','idle');
end $$;

revoke all on function public.bba_join_queue(text) from public;
revoke all on function public.bba_queue_status(text) from public;
revoke all on function public.bba_leave_queue(text) from public;
grant execute on function public.bba_join_queue(text) to anon, authenticated;
grant execute on function public.bba_queue_status(text) to anon, authenticated;
grant execute on function public.bba_leave_queue(text) to anon, authenticated;
