# Online payment gateway — activation guide

Infrastructure is in place and **disabled by default**. Nothing changes for
customers until all activation steps below are done.

## Already built
- Order payment method `online_gateway` with statuses
  `pending_payment` → `paid` (order `awaiting_payment` → `confirmed`).
- Settings: `onlinePaymentEnabled` (bool), `gatewayProvider`
  (`zarinpal` | `zibal` | `idpay`), editable in the admin panel.
- `POST /api/payments/create` — owner-checked (tracking token or account),
  creates a row in the `payments` table, returns `{ redirectUrl }`.
- `GET|POST /api/payments/callback/:provider` — verifies via the adapter,
  marks attempt + order paid (idempotent), broadcasts `order:updated`,
  redirects to `/payment/result?status=success|failed|unavailable&code=...`.
- `GET /api/payments/status/:orderCode?token=...`
- Frontend: «پرداخت آنلاین» option appears only when enabled; after order
  creation the customer is redirected to the gateway; result banner on
  `/payment/result`.
- Stats exclude `pending_payment` orders from revenue/counts.
- Same endpoints exist in the Node server (`server/api.js`, attempts in
  `db.payments`).

## To activate later
1. Get a merchant account (ZarinPal / Zibal / IDPay) and the merchant ID.
2. Store the secret — never in settings or the database:
   - Cloudflare: Worker secret `GATEWAY_MERCHANT_ID`
     (`wrangler secret put GATEWAY_MERCHANT_ID`, or dashboard → Worker →
     Settings → Variables and Secrets).
   - Node server: env var `GATEWAY_MERCHANT_ID`.
3. Implement the adapter where marked `TODO(gateway)`:
   - Worker: `gatewayAdapter` in `cloudflare/src/index.js`
   - Node: `gatewayAdapter` in `server/api.js`
   Interface:
   - `createPayment({ amount, orderCode, callbackUrl, mobile })`
     → `{ redirectUrl, authority }` (amount is in **toman**; convert if the
     provider wants rial).
   - `verifyPayment({ authority, amount, params })` → `{ ok, refId }`
     Must verify server-to-server with the provider; never trust callback
     params alone. Check the amount matches the attempt.
4. In admin settings choose the provider and enable «درگاه پرداخت آنلاین».
5. Test with a small real order end to end (pay, cancel at gateway, retry).

Callback URL to register with the provider (if asked):
`https://tehrooni.rexm.ir/api/payments/callback/<provider>`
