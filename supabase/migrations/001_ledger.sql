-- Configure the access fingerprint separately. Only hashes belong in SQL.
create schema ledger_private;
revoke all on schema ledger_private from public, anon, authenticated;
create table ledger_private.gate (fingerprint text primary key check(fingerprint ~ '^[0-9a-f]{64}$'));
alter table ledger_private.gate enable row level security;
revoke all on ledger_private.gate from public, anon, authenticated;
-- The only definer routine reads a credential fingerprint, never account data.
create function ledger_private.scope() returns text
language sql stable security definer set search_path = '' as $$
  with req as (select nullif(current_setting('request.headers',true),'')::jsonb as h)
  select h->>'x-ledger-id' from req
  where length(h->>'x-ledger-access')=64 and exists (
    select 1 from ledger_private.gate where fingerprint =
    encode(sha256(convert_to(h->>'x-ledger-access','UTF8')),'hex'))
$$;
revoke all on function ledger_private.scope() from public, anon, authenticated;
grant execute on function ledger_private.scope() to anon;
create table public.ledger_vault (
  slot text primary key check(slot ~ '^[0-9a-f]{64}$'),
  revision uuid not null,
  payload text not null check(octet_length(payload) between 40 and 6200000),
  expires timestamptz,
  refreshed timestamptz not null default now()
);
alter table public.ledger_vault enable row level security;
revoke all on public.ledger_vault from public,anon,authenticated;
grant select,insert on public.ledger_vault to anon;
grant update(revision,payload,expires,refreshed) on public.ledger_vault to anon;
create policy scoped_read on public.ledger_vault for select to anon
 using (slot = (select ledger_private.scope()));
create policy scoped_create on public.ledger_vault for insert to anon
 with check (slot = (select ledger_private.scope()));
create policy scoped_replace on public.ledger_vault for update to anon
 using (slot = (select ledger_private.scope()))
 with check (slot = (select ledger_private.scope()));
create index ledger_expiry on public.ledger_vault(expires) where expires is not null;
create extension if not exists pg_cron;
select cron.schedule('ledger-expiry','*/15 * * * *',
  'delete from public.ledger_vault where expires < now()');

