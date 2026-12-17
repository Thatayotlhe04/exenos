-- Service terms are provisioned by the operator, never by a browser role.
create table public.exenos_terms (
 slot text primary key check(slot ~ '^[0-9a-f]{64}$'),
 term uuid not null unique default gen_random_uuid(),
 tier text not null check(tier in ('Growth','Enterprise')),
 starts_at timestamptz not null, ends_at timestamptz not null,
 packs smallint not null default 0 check(packs between 0 and 5 and (packs=0 or tier='Enterprise')),
 revoked boolean not null default false,
 check(ends_at>starts_at and ends_at<=starts_at+interval '32 days')
);
alter table public.exenos_terms enable row level security;
revoke all on public.exenos_terms from public,anon,authenticated;
grant select on public.exenos_terms to anon;
create policy own_paid_term on public.exenos_terms for select to anon
 using(slot=(select ledger_private.scope()));
create table ledger_private.receipts (
 payment_hash text primary key, slot text not null, term uuid not null,
 tier text not null, packs smallint not null, paid_minor bigint not null check(paid_minor>0),
 currency text not null check(currency in ('USD','BWP')), recorded_at timestamptz not null default now()
);
alter table ledger_private.receipts enable row level security;
revoke all on ledger_private.receipts from public,anon,authenticated;
create policy no_client on ledger_private.receipts as restrictive for all to anon,authenticated using(false) with check(false);

-- Run only after reconciling the actual receipt against the agreed quote.
-- A repeat receipt aborts both mutations in the same transaction.
create function ledger_private.confirm_payment(billing_ref text,selected_tier text,receipt text,paid_minor bigint,currency text,extra_packs integer default 0)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 ref text:=lower(trim(billing_ref));
 prior_term public.exenos_terms;
 issued uuid:=gen_random_uuid();
 dt timestamptz:=now();
begin
 if receipt is null or upper(trim(receipt)) !~ '^[A-Z0-9-]{6,80}$'
   or ref is null or ref !~ '^[a-f0-9]{64}$' then raise exception 'Invalid receipt or billing reference'; end if;
 if currency='BWP' and paid_minor<>(case selected_tier when 'Growth' then 300000 else 750000 end + 60000*extra_packs) then raise exception 'Price mismatch'; end if;
 perform pg_advisory_xact_lock(hashtextextended(ref,0));
 select * into prior_term from public.exenos_terms where slot=ref for update;
 if found and not prior_term.revoked and prior_term.ends_at>dt then
   raise exception 'Already active. Reconcile renewal after this term.';
 end if;
 insert into ledger_private.receipts values(encode(sha256(convert_to(upper(trim(receipt)),'UTF8')),'hex'),ref,issued,selected_tier,extra_packs,paid_minor,currency,dt);
 insert into public.exenos_terms values(ref,issued,selected_tier,dt,dt+interval '1 month',extra_packs,false)
 on conflict(slot) do update set term=excluded.term,tier=excluded.tier,starts_at=excluded.starts_at,ends_at=excluded.ends_at,packs=excluded.packs,revoked=false;
 return issued;
end $$;
revoke all on function ledger_private.confirm_payment(text,text,text,bigint,text,integer) from public,anon,authenticated;
