# EduDLX website + checkout

## Files (all go in the repository root, no folders)
| File | What it is |
|---|---|
| index.html | The website (updated prices, "Proceed to Pay" opens checkout) |
| checkout.html / checkout.css / checkout.js | Checkout page |
| payment-api.js | Every server call, and your backend address |
| payment-status.html | Pending, success and failed screens |
| phonepe-qr.png | PhonePe QR (payee: RAVI MANOJ) |

## Upload to GitHub Pages
1. Unzip on your computer.
2. In the repository: **Add file > Upload files**, drag in all the files, **Commit changes**. index.html is replaced.
3. Wait a minute or two, hard refresh the site, then press **Proceed to Pay**.

## How payment works today (no backend)
- **PhonePe QR:** the student pays, types the 12-digit UTR and submits. The details are emailed to you through Web3Forms (the same service your forms use). The student sees **Pending**.
- **You must check PhonePe** for that amount and UTR before enrolling anyone. A submitted UTR is not proof of payment.
- **Online payment (UPI, cards, net banking):** switched off until a backend and a gateway account exist.
- **Coupons:** no codes exist. No discount is applied until a backend validates one.
- **Success screen:** appears only when your backend reports success.

## Needed for real online payments
1. A Razorpay or Cashfree merchant account, approved after business/KYC checks.
2. A backend (Node, Python, serverless functions...) that holds the secret keys. GitHub Pages cannot do this.
3. Set `apiBase` in payment-api.js to the backend address.

## API endpoints the backend must provide
All JSON over HTTPS. Allow CORS only from your website's origin.

### POST /api/orders
Request: `{name, email, phone, plan, payOption: "full|i1|i2|i3", channel: "upi|debit|credit|netbanking", coupon}`
Reply: `{orderId, checkoutUrl}` (checkoutUrl is the gateway's hosted payment page, https only)
Set the gateway return URL to `payment-status.html?order=<orderId>`.

### GET /api/payments/{orderId}
Reply: `{status: "success|pending|failed", amount, course, message}`

### POST /api/payments/qr-reference
Request: `{orderId, name, email, phone, plan, payOption, coupon, amount, utr}`
Reply: `{orderId, status: "pending"}` (never "success")

### POST /api/coupons/validate
Request: `{code, payOption}`
Reply: `{valid: true|false, discount, message}` (discount is rupees off the amount being paid now)

### POST /api/webhooks/gateway (called by Razorpay/Cashfree, not by the website)
Verify the webhook signature, then mark the order paid. This is what turns a status into "success".

## Backend rules
- Calculate amounts on the server: ₹3,299, or ₹1,099 + ₹1,100 + ₹1,100. Ignore amounts from the browser.
- Allow installment 2 only after 1 is paid, and 3 after 2.
- Verify every gateway signature. Make webhooks safe to receive twice.
- Reject a UTR that was already used. Rate limit all endpoints.
- Use long random order IDs, and do not return personal details from the status endpoint.
- Never store card numbers, CVV or UPI PIN.

## Testing checklist
- [ ] Proceed to Pay opens checkout.html
- [ ] Empty form shows errors; a wrong email, mobile or UTR is rejected
- [ ] Each payment option shows ₹3,299 / ₹1,099 / ₹1,100 / ₹1,100
- [ ] Switching between PhonePe QR and Online payment works
- [ ] Scan the QR with your own phone: payee is RAVI MANOJ
- [ ] Copy button copies the reference
- [ ] A coupon gives no discount while there is no backend
- [ ] Submit one test reference: the email arrives and the page says Pending
- [ ] payment-status.html?order=anything-123 never shows success
- [ ] Menu and layout work on a phone
