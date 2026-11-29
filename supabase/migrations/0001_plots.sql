-- Land Alavu: cloud sync for saved plots.
-- Run this whole file ONCE in Supabase -> SQL Editor -> New query -> Run.
-- It is safe to run again later (create if not exists / create or replace).
--
-- Design (same idea as the Gajjanji app):
--   * one row per plot per user, the plot itself is stored as text (json)
--   * a signed-in user can only READ their own rows (row level security)
--   * nobody can write to the table directly: all writes go through the two
--     functions below, which check the input and run as the table owner
--   * "newest change wins": an older copy never overwrites a newer one
--   * a deleted plot stays as a small "del = true" row so other phones remove it too

create table if not exists public.plots (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  json       text        not null default '',
  upd        bigint      not null default 0,   -- change time in ms, set by the app
  del        boolean     not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint plots_id_len   check (char_length(id) between 1 and 64),
  constraint plots_json_len check (char_length(json) <= 1000000)
);

alter table public.plots enable row level security;

drop policy if exists plots_select_own on public.plots;
create policy plots_select_own on public.plots
  for select to authenticated
  using (user_id = (select auth.uid()));

-- No insert / update / delete policy on purpose: direct writes are refused.
revoke all on public.plots from anon, authenticated;
grant select on public.plots to authenticated;

-- ---------------------------------------------------------------------------
-- plot_put: create or update one plot of the signed-in user.
-- ---------------------------------------------------------------------------
create or replace function public.plot_put(p_id text, p_json text, p_upd bigint, p_del boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n   integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if p_id is null or char_length(p_id) < 1 or char_length(p_id) > 64 then
    raise exception 'bad plot id' using errcode = '22023';
  end if;
  if p_upd is null or p_upd < 0 or p_upd > 99999999999999 then
    raise exception 'bad change time' using errcode = '22023';
  end if;
  if coalesce(p_del, false) then
    p_json := '';
  end if;
  p_json := coalesce(p_json, '');
  if char_length(p_json) > 1000000 then
    raise exception 'plot too large' using errcode = '54000';
  end if;

  -- at most 5000 plots per user (a new id only; updating an old one is always fine)
  if not exists (select 1 from public.plots where user_id = uid and id = p_id) then
    select count(*) into n from public.plots where user_id = uid;
    if n >= 5000 then
      raise exception 'too many plots' using errcode = '54000';
    end if;
  end if;

  insert into public.plots as t (user_id, id, json, upd, del)
  values (uid, p_id, p_json, p_upd, coalesce(p_del, false))
  on conflict (user_id, id) do update
    set json = excluded.json,
        upd  = excluded.upd,
        del  = excluded.del
    where t.upd <= excluded.upd;          -- newest change wins
end;
$$;

revoke all on function public.plot_put(text, text, bigint, boolean) from public, anon;
grant execute on function public.plot_put(text, text, bigint, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- delete_my_account: removes the signed-in user and every cloud copy.
-- Needed for the in-app "Delete my account" button (Google Play requires it).
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  delete from public.plots where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
