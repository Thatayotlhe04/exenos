# Operator guide for EXENOS 9

The workspace owner chooses Billing. An invoice request opens in their mail app and includes a non-secret billing reference. Each registered account has a stable reference derived by the backend, separate from its vault slot. An email does not grant access.

## Issuing the first term

1. Check the organisation, its purchasing authority, billing reference and written scope. Confirm that the workspace owner sees the same reference in Billing. Never use meter references or invoice documents as identifiers in PayPal.
2. Quote fees before applicable tax. Growth costs P3,000 for 60 imports and 360 retained documents. Enterprise costs P7,500 for 150 imports and 650 retained documents. Pre-order up to five additional packs of 50 at P600 each with Enterprise. Deleting a document frees storage only.
3. For a PayPal request, agree an exact USD amount, rate source, rate date, validity and fees with the buyer. PayPal’s REST currency list omits BWP. Issue one invoice to the approved purchaser through your PayPal merchant account. Use a unique invoice number. Confirm that the recipient, amount, currency, taxes and service dates are correct. For local procurement use an approved BWP invoice instead.
4. In the actual receiving account match the completed payment to the invoice, workspace, currency and full agreed amount. Never accept a screenshot, pending payment or customer-supplied confirmation as proof. Record the transaction ID in your finance records. The operator alone checks USD conversion. Never reuse a receipt.
5. In the EXENOS Supabase SQL editor, replace the sample placeholders below. The example covers one Growth term, P3,000 in thebe. Use USD cents and currency USD for a verified PayPal invoice. Use only the agreed base fee excluding separately recorded taxes. Enter the number of Enterprise packs in the last argument. The statement rejects invalid references, duplicate receipts and overlapping active terms.

```sql
select ledger_private.confirm_payment(
  '<64-character billing reference>', 'Growth',
  '<settled transaction ID>', 300000, 'BWP', 0
);
```

6. Record the returned term ID privately. Ask the buyer to refresh. Expired and revoked terms block imports and preserve history. Issue the next term only after expiry and verification of renewal. Refunds or reversals require manual reconciliation and revocation by term ID.

```sql
update public.exenos_terms set revoked=true
where term='<confirmed term UUID>'::uuid returning tier,revoked;
```

The PayPal connection inside ChatGPT is separate from the website. There is no auto-renewal, card capture, live webhook or automatic currency conversion. No payment credentials belong in public files. Do not activate paid plans by changing deployment settings.

## Costs and gross margin

Count payment fees, FX, variable hosting, extraction, human review, active support and direct fulfilment. For a margin above 70%, total direct cost must stay below P900 on Growth, P2,250 on Enterprise and P180 per additional pack. At 90% the ceilings are P300, P750 and P60. At an illustrative P200 per hour, two hours plus P300 direct expenses on Growth yield 76.7%. Five hours plus P700 on Enterprise yield 77.3%. Track actual costs before committing to service hours. Exclude tax collected for a third party from net revenue. Price engineering advice and active dispute handling separately.

Merchant guidance at https://www.paypal.com/bw/legalhub/paypal/useragreement-full and https://developer.paypal.com/api/codes/currency
