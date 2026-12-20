# Security policy

EXENOS 9 is a pilot. Only the current version receives fixes. An independent assessment is still required before confidential enterprise deployments.

## Report a problem privately

Email tsenangthatayotlhe04@gmail.com with the affected route, date and time, release, impact and a minimal reproduction using fictional data. Do not send credentials, reset codes, statements or live customer details. Avoid public issues for vulnerabilities. Only test an account you control. Stop if other customers’ data appears.

## Deployment checks

- Use separate Supabase projects and vault keys per environment before working with live records. Keep the vault secret in encrypted server settings. Back up key material privately. Changing the encryption key without migration makes records unreadable.
- Apply migrations in order. Check row security on both public tables. Only an authorised operator can issue a paid term. Confirm that anonymous and signed-in roles cannot write terms or call the payment function. Never expose a service role key.
- Require the expected origin, JSON and workspace header. Authenticated writes require a session-bound guard and server checks. The eight-hour session cookie is Secure, HttpOnly and SameSite Strict. Use separate named logins. Store single-use recovery codes privately.
- Within each 15-minute window, limit authenticated requests per member to 100 reads and 60 writes, and to 240 writes across a workspace. Recovery mail requests and mailbox binding are capped at four per relevant key. Login, signup, test workspace and verification limits also apply. Counters use optimistic concurrency. Conflicting writes can require a retry. Distributed abuse and creation of multiple trials require additional controls.
- Browser OCR runs locally. Review poor scans and conflicting readings. The API validates structured data and recalculates outputs. Retained source fingerprints do not establish authenticity.
- Run `npm test`, `python3 tests/site.py` and `npm run test:release` in an environment with no customer data or credentials. Run `npm run test:storage` separately against a disposable database before release. Record unavailable checks as unknown and hold promotion until verified. Keep production variables out of untrusted builds and preview environments. The build clears the test processes’ environment except for PATH, LANG and TZ. The host and parent process are still trusted. Node permission flags cannot isolate untrusted native code or workers. Verify sender ownership and test inbox delivery before enabling external email. Never place secrets in issues, chat, client code or logs.
- For suspected compromise, restrict affected access, preserve redacted evidence, revoke sessions and affected grants, assess notification duties, restore with verified backups and recheck controls. Never roll back to a release that ignores the paid term table.

Known limits include no MFA or SSO, manual payment reconciliation, limited retained decision history and unverified real-world OCR performance. This policy does not certify security or regulatory compliance.

## Document review

A file and its text boxes live only in the open import flow. Keep other people away from an unlocked device. Closing the dialog releases references and cancels the active reader. Browser garbage collection and disk caches are outside the application's control. A document hash is not proof of authenticity. The browser flags retries and arithmetic differences. The server always validates the submitted fields independently.

Only a permanent workspace owner can correct a recorded tariff peak. Corrections keep the same units and record reason codes, actors and previous values. Reopen approvals before changing the source. A changed dependency invalidates later approval snapshots. Check the source separately before relying on a correction. The pilot history is limited to ten corrections per record and follows the record's deletion lifecycle.
