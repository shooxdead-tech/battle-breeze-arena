-- Ensure pgcrypto functions are visible to the account RPCs.
create schema if not exists extensions;

alter function public.register_bba_player(text, text)
  set search_path = public, extensions;
alter function public.login_bba_player(text, text)
  set search_path = public, extensions;
alter function public.bba_buy_skin(text, text)
  set search_path = public, extensions;
alter function public.bba_equip_skin(text, text)
  set search_path = public, extensions;
alter function public.bba_save_settings(text, jsonb)
  set search_path = public, extensions;
