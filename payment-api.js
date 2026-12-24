/* EduDLX payment API. Every call to a server lives in this file.
   This file is public. NEVER put secret keys, bank details or webhook secrets here. */
const PAY_CONFIG = {
  apiBase: '',                       // your backend, e.g. 'https://api.yourdomain.com'. Empty = no backend yet
  web3formsKey: '017d6834-4e1e-4c1d-a3f9-abaee45876ed', // same public key the website forms already use
  dashboardUrl: 'index.html#login',  // "Continue to dashboard" button
  email: 'devlaunchxtechnologies@gmail.com',
  phone: '+916281437133',
  phoneText: '+91 62814 37133'
};

/* Display prices. The backend must calculate the real amount itself and ignore amounts sent by the browser. */
const PRICING = {
  plan: 'EduDLX Standard Plan',
  total: 3299,
  installments: [1099, 1100, 1100]
};

const PaymentAPI = (() => {
  const hasBackend = () => Boolean(PAY_CONFIG.apiBase);

  async function request(path, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await fetch(PAY_CONFIG.apiBase + path, {
        method: body ? 'POST' : 'GET',
        headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
        signal: ctrl.signal
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    hasBackend,

    /* POST /api/orders -> { orderId, checkoutUrl } (checkoutUrl = gateway hosted page) */
    createOrder: order => request('/api/orders', order),

    /* POST /api/coupons/validate -> { valid, discount, message } */
    validateCoupon: (code, payOption) => request('/api/coupons/validate', { code, payOption }),

    /* GET /api/payments/:orderId -> { status: 'success'|'pending'|'failed', amount, course, message }
       This is the ONLY source of a "successful" result. */
    getStatus: orderId => request('/api/payments/' + encodeURIComponent(orderId)),

    /* POST /api/payments/qr-reference -> { orderId, status: 'pending' }
       Until a backend exists, the details are emailed to EduDLX for manual checking. */
    async submitQrReference(details) {
      if (hasBackend()) return request('/api/payments/qr-reference', details);
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          ...details,
          access_key: PAY_CONFIG.web3formsKey,
          subject: 'Payment to verify: ' + details.orderId,
          from_name: 'EduDLX Checkout',
          note: 'NOT VERIFIED. Check the money in PhonePe before confirming this student.'
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error('Submission failed');
      return { orderId: details.orderId, status: 'pending' };
    }
  };
})();

/* Small helpers shared by both pages. */
const rupees = n => '₹' + Number(n).toLocaleString('en-IN');
const store = {
  get(key) { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ } }
};
