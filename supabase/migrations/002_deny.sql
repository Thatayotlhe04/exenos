create policy deny_client_access on ledger_private.gate as restrictive for all to anon,authenticated using(false) with check(false);
