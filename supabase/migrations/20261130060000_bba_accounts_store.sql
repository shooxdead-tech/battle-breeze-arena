create extension if not exists pgcrypto;

create table if not exists public.bba_players (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  password_hash text not null,
  gbuks bigint not null default 500,
  infinite_gbuks boolean not null default false,
  owned_skins text[] not null default '{}',
  equipped_skin text not null default 'peixoto',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create unique index if not exists bba_players_username_unique on public.bba_players (lower(username));

create table if not exists public.bba_sessions (
  token_hash text primary key,
  player_id uuid not null references public.bba_players(id) on delete cascade,
  expires_at timestamptz not null
);

alter table public.bba_players enable row level security;
alter table public.bba_sessions enable row level security;
revoke all on public.bba_players, public.bba_sessions from anon, authenticated;
grant execute on function public.register_bba_player(text,text) to anon, authenticated;
grant execute on function public.login_bba_player(text,text) to anon, authenticated;
grant execute on function public.bba_buy_skin(text,text) to anon, authenticated;
grant execute on function public.bba_equip_skin(text,text) to anon, authenticated;
grant execute on function public.bba_save_settings(text,jsonb) to anon, authenticated;

create or replace function public.bba_profile(p_id uuid)
returns jsonb language sql security definer set search_path = public
as $$
  select jsonb_build_object(
    'id', id, 'username', username, 'gbuks', gbuks,
    'infiniteGbuks', infinite_gbuks, 'ownedSkins', owned_skins,
    'equippedSkin', equipped_skin, 'settings', settings
  ) from public.bba_players where id = p_id;
$$;

create or replace function public.register_bba_player(p_username text, p_password text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare v_id uuid; v_token text;
begin
  if p_username is null or length(trim(p_username)) < 3 or length(p_username) > 20
    or p_username !~ '^[A-Za-z0-9_]+$' then
    raise exception 'Nome deve ter 3 a 20 caracteres (letras, números ou _).';
  end if;
  if p_password is null or length(p_password) < 8 then
    raise exception 'A senha precisa ter pelo menos 8 caracteres.';
  end if;
  insert into public.bba_players(username,password_hash,gbuks,infinite_gbuks)
  values (trim(p_username), crypt(p_password, gen_salt('bf')), 500, lower(trim(p_username)) = 'what')
  returning id into v_id;
  v_token := encode(gen_random_bytes(32),'hex');
  insert into public.bba_sessions(token_hash,player_id,expires_at)
  values (encode(digest(v_token,'sha256'),'hex'),v_id,now()+interval '30 days');
  return jsonb_build_object('token',v_token,'profile',public.bba_profile(v_id));
exception when unique_violation then
  raise exception 'Esse nome já está em uso. Escolha outro.';
end;
$$;

create or replace function public.login_bba_player(p_username text, p_password text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare v_player public.bba_players%rowtype; v_token text;
begin
  select * into v_player from public.bba_players where lower(username)=lower(trim(p_username));
  if v_player.id is null or v_player.password_hash <> crypt(p_password,v_player.password_hash) then
    raise exception 'Nome ou senha incorretos.';
  end if;
  v_token := encode(gen_random_bytes(32),'hex');
  insert into public.bba_sessions(token_hash,player_id,expires_at)
  values (encode(digest(v_token,'sha256'),'hex'),v_player.id,now()+interval '30 days');
  return jsonb_build_object('token',v_token,'profile',public.bba_profile(v_player.id));
end;
$$;

create or replace function public.bba_buy_skin(p_token text, p_skin text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare v_player public.bba_players%rowtype;
begin
  select p.* into v_player from public.bba_players p join public.bba_sessions s on s.player_id=p.id
  where s.token_hash=encode(digest(p_token,'sha256'),'hex') and s.expires_at>now() for update;
  if v_player.id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
  if p_skin not in ('peixoto','gatito','goldem','rick','esqueleto') then raise exception 'Skin inválida.'; end if;
  if p_skin = any(v_player.owned_skins) then raise exception 'Você já possui essa skin.'; end if;
  if not v_player.infinite_gbuks and v_player.gbuks < 500 then raise exception 'GBuks insuficientes.'; end if;
  update public.bba_players set
    gbuks = case when infinite_gbuks then gbuks else gbuks - 500 end,
    owned_skins = array_append(owned_skins,p_skin)
  where id=v_player.id;
  return public.bba_profile(v_player.id);
end;
$$;

create or replace function public.bba_equip_skin(p_token text, p_skin text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  select p.id into v_id from public.bba_players p join public.bba_sessions s on s.player_id=p.id
  where s.token_hash=encode(digest(p_token,'sha256'),'hex') and s.expires_at>now();
  if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
  update public.bba_players set equipped_skin=p_skin
  where id=v_id and (p_skin='peixoto' or p_skin=any(owned_skins));
  if not found then raise exception 'Você ainda não possui essa skin.'; end if;
  return public.bba_profile(v_id);
end;
$$;

create or replace function public.bba_save_settings(p_token text, p_settings jsonb)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  select p.id into v_id from public.bba_players p join public.bba_sessions s on s.player_id=p.id
  where s.token_hash=encode(digest(p_token,'sha256'),'hex') and s.expires_at>now();
  if v_id is null then raise exception 'Sessão expirada. Entre novamente.'; end if;
  update public.bba_players set settings=coalesce(p_settings,'{}'::jsonb) where id=v_id;
  return public.bba_profile(v_id);
end;
$$;

revoke all on function public.bba_profile(uuid) from public;
revoke all on function public.register_bba_player(text,text) from public;
revoke all on function public.login_bba_player(text,text) from public;
revoke all on function public.bba_buy_skin(text,text) from public;
revoke all on function public.bba_equip_skin(text,text) from public;
revoke all on function public.bba_save_settings(text,jsonb) from public;
grant execute on function public.register_bba_player(text,text) to anon, authenticated;
grant execute on function public.login_bba_player(text,text) to anon, authenticated;
grant execute on function public.bba_buy_skin(text,text) to anon, authenticated;
grant execute on function public.bba_equip_skin(text,text) to anon, authenticated;
grant execute on function public.bba_save_settings(text,jsonb) to anon, authenticated;
