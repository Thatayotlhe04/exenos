# Security policy

EXENOS 8 is a pilot. Only the current version receives fixes. An independent assessment is still required before confidential enterprise deployments.

## Report a problem privately

Email tsenangthatayotlhe04@gmail.com with the affected route, date and time, release, impact and a minimal reproduction using fictional data. Do not send credentials, reset codes, statements or live customer details. Avoid public issues for vulnerabilities. Only test an account you control. Stop if other customers’ data appears.

## Deployment checks

- Use separate Supabase projects and vault keys per environment before working with live records. Keep the vault secret in encrypted server settings. Back up key material privately. Changing the encryption key without migration makes records unreadable.
- Apply migrations in order. Check row security on both public tables. Only an authorised operator can issue a paid term. Confirm that anonymous and signed-in roles cannot write terms or call the payment function. Never expose a service role key.
- Require the expected origin, JSON and workspace header. Authenticated writes require a session-bound guard and server checks. The eight-hour session cookie is Secure, HttpOnly and SameSite Strict. Use separate named logins. Store single-use recovery codes privately.
- Within each 15-minute window, limit authenticated requests per member to 100 reads and 60 writes, and to 240 writes across a workspace. Recovery mail requests and mailbox binding are capped at four per relevant key. Login, signup, test workspace and verification limits also apply. Counters use optimistic concurrency. Conflicting writes can require a retry. Distributed abuse and creation of multiple trials require additional controls.
- Browser OCR runs locally. Review poor scans and conflicting readings. The API validates structured data and recalculates outputs. Retained source fingerprints do not establish authenticity.
- Run npm test, python3 tests/site.py, npm audit and the production vault canary after dependency changes. Verify sender ownership and test inbox delivery before enabling external email. Never place secrets in issues, chat, client code or logs.
- For suspected compromise, restrict affected access, preserve redacted evidence, revoke sessions and affected grants, assess notification duties, restore with verified backups and recheck controls. Never roll back to a release that ignores the paid term table.

Known limits include no MFA or SSO, manual payment reconciliation, limited retained decision history and unverified real-world OCR performance. This policy does not certify security or regulatory compliance.
