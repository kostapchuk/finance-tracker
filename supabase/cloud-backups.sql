begin;

create table if not exists public.cloud_backups (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  snapshot jsonb not null
);

create index if not exists cloud_backups_user_id_id
  on public.cloud_backups (user_id, id desc);

alter table public.cloud_backups enable row level security;
revoke all on public.cloud_backups from anon, authenticated;
grant select on public.cloud_backups to authenticated;
drop policy if exists "Read own cloud backups" on public.cloud_backups;
create policy "Read own cloud backups" on public.cloud_backups
  for select to authenticated using (user_id = (select auth.uid()));

drop function if exists public.save_cloud_backup(jsonb, uuid);

create or replace function public.save_cloud_backup(
  p_snapshot jsonb,
  p_expected_user uuid,
  p_expected_backup bigint default null
) returns table (id bigint, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  saved public.cloud_backups%rowtype;
  latest_id bigint;
begin
  if owner_id is null or owner_id is distinct from p_expected_user then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;

  if p_snapshot is null
    or pg_catalog.octet_length(p_snapshot::text) > 5000000
    or p_snapshot->'version' is distinct from '1'::jsonb
    or pg_catalog.jsonb_typeof(p_snapshot->'accounts') is distinct from 'array'
    or pg_catalog.jsonb_typeof(p_snapshot->'transactions') is distinct from 'array'
    or not exists (
      select 1 from pg_catalog.jsonb_each(p_snapshot) as field(name, value)
      where field.name in (
        'accounts', 'transactions', 'loans', 'categories', 'incomeSources', 'customCurrencies'
      )
      and pg_catalog.jsonb_typeof(field.value) = 'array'
      and field.value <> '[]'::jsonb
    )
  then
    raise exception 'Invalid backup snapshot' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 0));

  select b.id into latest_id
    from public.cloud_backups b
    where b.user_id = owner_id order by b.id desc limit 1;

  if latest_id is distinct from p_expected_backup then
    raise exception 'Cloud data has changed' using errcode = 'P0002';
  end if;

  insert into public.cloud_backups as b (user_id, snapshot)
    values (owner_id, p_snapshot)
    returning b.id, b.created_at into saved.id, saved.created_at;

  delete from public.cloud_backups b
    where b.user_id = owner_id and b.id in (
      select old.id from public.cloud_backups old
      where old.user_id = owner_id order by old.id desc offset 3
    );

  return query select saved.id, saved.created_at;
end;
$$;

revoke all on function public.save_cloud_backup(jsonb, uuid, bigint) from public, anon, authenticated;
grant execute on function public.save_cloud_backup(jsonb, uuid, bigint) to authenticated;

create or replace function public.delete_cloud_account(p_expected_user uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or owner_id is distinct from p_expected_user then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 0));

  -- The foreign key removes this user's snapshots in the same transaction.
  delete from auth.users u where u.id = owner_id;
end;
$$;

revoke all on function public.delete_cloud_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_cloud_account(uuid) to authenticated;

commit;
