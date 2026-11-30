-- Friends and party system for Battle Breeze Arena.
create table if not exists public.bba_friendships (
  player_low uuid not null references public.bba_players(id) on delete cascade,
  player_high uuid not null references public.bba_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(player_low, player_high),
  check(player_low < player_high)
);
create table if not exists public.bba_friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.bba_players(id) on delete cascade,
  receiver_id uuid not null references public.bba_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(sender_id, receiver_id),
  check(sender_id <> receiver_id)
);
create table if not exists public.bba_parties (
  id uuid primary key default gen_random_uuid(),
  leader_id uuid not null references public.bba_players(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.bba_party_members (
  party_id uuid not null references public.bba_parties(id) on delete cascade,
  player_id uuid not null unique references public.bba_players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(party_id, player_id)
);
create table if not exists public.bba_party_invites (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.bba_parties(id) on delete cascade,
  sender_id uuid not null references public.bba_players(id) on delete cascade,
  receiver_id uuid not null references public.bba_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(party_id, receiver_id),
  check(sender_id <> receiver_id)
);
alter table public.bba_friendships enable row level security;
alter table public.bba_friend_requests enable row level security;
alter table public.bba_parties enable row level security;
alter table public.bba_party_members enable row level security;
alter table public.bba_party_invites enable row level security;
revoke all on public.bba_friendships,public.bba_friend_requests,public.bba_parties,public.bba_party_members,public.bba_party_invites from anon,authenticated;

create or replace function public.bba_friends_list(p_token text)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_id uuid; v_result jsonb;
begin
 select player_id into v_id from public.bba_sessions where token_hash=encode(digest(p_token,'sha256'),'hex') and expires_at>now();
 if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 select jsonb_build_object(
  'friends',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'username',p.username) order by p.username)
   from public.bba_friendships f join public.bba_players p on p.id=case when f.player_low=v_id then f.player_high else f.player_low end
   where f.player_low=v_id or f.player_high=v_id),'[]'::jsonb),
  'incoming',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'username',p.username) order by r.created_at)
   from public.bba_friend_requests r join public.bba_players p on p.id=r.sender_id where r.receiver_id=v_id),'[]'::jsonb),
  'outgoing',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'username',p.username) order by r.created_at)
   from public.bba_friend_requests r join public.bba_players p on p.id=r.receiver_id where r.sender_id=v_id),'[]'::jsonb),
  'invites',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'party_id',i.party_id,'username',p.username) order by i.created_at)
   from public.bba_party_invites i join public.bba_players p on p.id=i.sender_id where i.receiver_id=v_id),'[]'::jsonb),
  'party',(select jsonb_build_object('id',pt.id,'leader_id',pt.leader_id,'members',
    (select coalesce(jsonb_agg(jsonb_build_object('id',mp.id,'username',mp.username) order by pm.joined_at),'[]'::jsonb)
     from public.bba_party_members pm join public.bba_players mp on mp.id=pm.player_id where pm.party_id=pt.id))
    from public.bba_party_members mine join public.bba_parties pt on pt.id=mine.party_id where mine.player_id=v_id limit 1)
 ) into v_result;
 return v_result;
end $$;

create or replace function public.bba_friend_request(p_token text,p_username text)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_id uuid; v_target uuid; v_low uuid; v_high uuid;
begin
 select player_id into v_id from public.bba_sessions where token_hash=encode(digest(p_token,'sha256'),'hex') and expires_at>now();
 if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 select id into v_target from public.bba_players where lower(username)=lower(trim(p_username));
 if v_target is null then raise exception 'Jogador não encontrado.'; end if;
 if v_target=v_id then raise exception 'Você não pode adicionar a si mesmo.'; end if;
 v_low:=least(v_id,v_target); v_high:=greatest(v_id,v_target);
 if exists(select 1 from public.bba_friendships where player_low=v_low and player_high=v_high) then raise exception 'Vocês já são amigos.'; end if;
 if exists(select 1 from public.bba_friend_requests where sender_id=v_target and receiver_id=v_id) then
   insert into public.bba_friendships(player_low,player_high) values(v_low,v_high) on conflict do nothing;
   delete from public.bba_friend_requests where (sender_id=v_id and receiver_id=v_target) or (sender_id=v_target and receiver_id=v_id);
   return jsonb_build_object('status','friends');
 end if;
 insert into public.bba_friend_requests(sender_id,receiver_id) values(v_id,v_target) on conflict(sender_id,receiver_id) do nothing;
 return jsonb_build_object('status','sent');
end $$;

create or replace function public.bba_friend_respond(p_token text,p_request uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_id uuid; v_sender uuid;
begin
 select player_id into v_id from public.bba_sessions where token_hash=encode(digest(p_token,'sha256'),'hex') and expires_at>now();
 if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 select sender_id into v_sender from public.bba_friend_requests where id=p_request and receiver_id=v_id;
 if v_sender is null then raise exception 'Solicitação não encontrada.'; end if;
 delete from public.bba_friend_requests where id=p_request;
 if p_accept then insert into public.bba_friendships(player_low,player_high) values(least(v_id,v_sender),greatest(v_id,v_sender)) on conflict do nothing; end if;
 return jsonb_build_object('status',case when p_accept then 'friends' else 'declined' end);
end $$;

create or replace function public.bba_party_invite(p_token text,p_friend uuid)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_id uuid; v_party uuid; v_leader uuid;
begin
 select player_id into v_id from public.bba_sessions where token_hash=encode(digest(p_token,'sha256'),'hex') and expires_at>now();
 if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 if not exists(select 1 from public.bba_friendships where player_low=least(v_id,p_friend) and player_high=greatest(v_id,p_friend)) then raise exception 'Adicione esse jogador como amigo primeiro.'; end if;
 select pt.id,pt.leader_id into v_party,v_leader from public.bba_party_members pm join public.bba_parties pt on pt.id=pm.party_id where pm.player_id=v_id;
 if v_party is null then
   insert into public.bba_parties(leader_id) values(v_id) returning id into v_party;
   insert into public.bba_party_members(party_id,player_id) values(v_party,v_id);
   v_leader:=v_id;
 end if;
 if v_leader<>v_id then raise exception 'Somente o líder pode convidar jogadores.'; end if;
 if (select count(*) from public.bba_party_members where party_id=v_party)>=4 then raise exception 'Grupo cheio: máximo de 4 jogadores.'; end if;
 if exists(select 1 from public.bba_party_members where player_id=p_friend) then raise exception 'Esse jogador já está em um grupo.'; end if;
 insert into public.bba_party_invites(party_id,sender_id,receiver_id) values(v_party,v_id,p_friend) on conflict(party_id,receiver_id) do update set created_at=now();
 return jsonb_build_object('status','invited');
end $$;

create or replace function public.bba_party_respond(p_token text,p_invite uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_id uuid; v_party uuid; v_leader uuid;
begin
 select player_id into v_id from public.bba_sessions where token_hash=encode(digest(p_token,'sha256'),'hex') and expires_at>now();
 if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 select party_id into v_party from public.bba_party_invites where id=p_invite and receiver_id=v_id;
 if v_party is null then raise exception 'Convite não encontrado.'; end if;
 delete from public.bba_party_invites where id=p_invite;
 if p_accept then
   if exists(select 1 from public.bba_party_members where player_id=v_id) then raise exception 'Saia do grupo atual antes de aceitar outro convite.'; end if;
   if (select count(*) from public.bba_party_members where party_id=v_party)>=4 then raise exception 'Esse grupo está cheio.'; end if;
   select leader_id into v_leader from public.bba_parties where id=v_party;
   if v_leader is null then raise exception 'Esse grupo não existe mais.'; end if;
   insert into public.bba_party_members(party_id,player_id) values(v_party,v_id);
 end if;
 return jsonb_build_object('status',case when p_accept then 'joined' else 'declined' end);
end $$;

create or replace function public.bba_party_leave(p_token text)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare v_id uuid; v_party uuid; v_leader uuid; v_next uuid;
begin
 select player_id into v_id from public.bba_sessions where token_hash=encode(digest(p_token,'sha256'),'hex') and expires_at>now();
 if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
 select pm.party_id,pt.leader_id into v_party,v_leader from public.bba_party_members pm join public.bba_parties pt on pt.id=pm.party_id where pm.player_id=v_id;
 if v_party is null then return jsonb_build_object('status','alone'); end if;
 delete from public.bba_party_members where party_id=v_party and player_id=v_id;
 if v_leader=v_id then
   select player_id into v_next from public.bba_party_members where party_id=v_party order by joined_at limit 1;
   if v_next is null then delete from public.bba_parties where id=v_party;
   else update public.bba_parties set leader_id=v_next where id=v_party; end if;
 end if;
 return jsonb_build_object('status','left');
end $$;

revoke all on function public.bba_friends_list(text) from public;
revoke all on function public.bba_friend_request(text,text) from public;
revoke all on function public.bba_friend_respond(text,uuid,boolean) from public;
revoke all on function public.bba_party_invite(text,uuid) from public;
revoke all on function public.bba_party_respond(text,uuid,boolean) from public;
revoke all on function public.bba_party_leave(text) from public;
grant execute on function public.bba_friends_list(text) to anon,authenticated;
grant execute on function public.bba_friend_request(text,text) to anon,authenticated;
grant execute on function public.bba_friend_respond(text,uuid,boolean) to anon,authenticated;
grant execute on function public.bba_party_invite(text,uuid) to anon,authenticated;
grant execute on function public.bba_party_respond(text,uuid,boolean) to anon,authenticated;
grant execute on function public.bba_party_leave(text) to anon,authenticated;
