(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const params = new URLSearchParams(location.search);
  const form = $('#studentForm');
  let method = 'qr';
  let coupon = null; // { code, discount } only ever set from a backend reply

  /* Order reference: kept for this browser tab so a refresh does not change it. */
  function newReference() {
    const d = new Date();
    const day = [d.getFullYear() % 100, d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('');
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const rand = [...crypto.getRandomValues(new Uint8Array(6))].map(b => chars[b % chars.length]).join('');
    return `EDX-${day}-${rand}`;
  }
  let orderId = store.get('edx-ref') || newReference();
  store.set('edx-ref', orderId);
  $('#orderRef').textContent = orderId;

  /* ---------- amounts and summary ---------- */
  const payOption = () => form.payOption.value;
  function amountDue() {
    const i = ['i1', 'i2', 'i3'].indexOf(payOption());
    const base = i < 0 ? PRICING.total : PRICING.installments[i];
    return Math.max(0, base - (coupon ? coupon.discount : 0));
  }
  function render() {
    const due = amountDue();
    $$('[data-due]').forEach(el => (el.textContent = rupees(due)));
    $('#sumTotal').textContent = rupees(PRICING.total - (coupon ? coupon.discount : 0));
    $('#discRow').hidden = !coupon;
    if (coupon) $('#sumDisc').textContent = '- ' + rupees(coupon.discount);
    $$('.steps li').forEach((li, i) => li.classList.toggle('now', payOption() === 'i' + (i + 1)));
  }
  form.payOption.addEventListener('change', () => { removeCoupon(); render(); });

  /* ---------- validation ---------- */
  const rules = {
    name: v => /^[\p{L}\p{M} .'-]{2,80}$/u.test(v.trim()) || 'Enter your full name (letters only).',
    email: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Enter a valid email, like name@example.com.',
    phone: v => /^(\+?91)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, '')) || 'Enter a 10-digit Indian mobile number.',
    utr: v => /^\d{12}$/.test(v.replace(/\s/g, '')) || 'Enter the 12-digit UTR number from your payment app.'
  };
  function check(input) {
    const result = rules[input.name](input.value);
    const ok = result === true;
    input.setAttribute('aria-invalid', String(!ok));
    $('#' + input.id + 'Err').textContent = ok ? '' : result;
    return ok;
  }
  $$('input[data-check]').forEach(i => {
    i.addEventListener('blur', () => i.value && check(i));
    i.addEventListener('input', () => i.getAttribute('aria-invalid') === 'true' && check(i));
  });
  function validate(names) {
    const bad = names.map(n => $(`[name="${n}"]`)).filter(i => !check(i));
    if (bad.length) bad[0].focus();
    return !bad.length;
  }
  const student = () => ({
    name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim(),
    plan: PRICING.plan, payOption: payOption(), coupon: coupon ? coupon.code : ''
  });

  /* ---------- payment method tabs ---------- */
  const tabs = $$('[role="tab"]');
  function show(name) {
    method = name;
    tabs.forEach(t => {
      const on = t.dataset.method === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $('#panel-' + t.dataset.method).hidden = !on;
    });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t.dataset.method));
    t.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const next = tabs[(i + 1) % tabs.length];
      next.focus(); show(next.dataset.method);
    });
  });

  /* ---------- copy buttons ---------- */
  async function copy(text, button) {
    let ok = true;
    try { await navigator.clipboard.writeText(text); }
    catch {
      const t = Object.assign(document.createElement('textarea'), { value: text });
      document.body.append(t); t.select();
      ok = document.execCommand('copy'); t.remove();
    }
    const label = button.textContent;
    button.textContent = ok ? 'Copied ✓' : 'Copy failed';
    setTimeout(() => (button.textContent = label), 1800);
  }
  $('#copyRef').addEventListener('click', e => copy(orderId, e.currentTarget));

  /* ---------- loading and messages ---------- */
  function busy(button, on, text) {
    button.disabled = on;
    button.classList.toggle('loading', on);
    if (on) { button.dataset.label = button.textContent; button.textContent = text; }
    else button.textContent = button.dataset.label;
  }
  function say(el, type, text) {
    el.className = 'msg ' + type;
    el.textContent = text;
    el.hidden = false;
  }

  /* ---------- coupon ---------- */
  function removeCoupon() {
    coupon = null;
    $('#couponInput').readOnly = false;
    $('#couponBtn').textContent = 'Apply';
    $('#couponMsg').hidden = true;
  }
  async function applyCoupon() {
    const input = $('#couponInput'), btn = $('#couponBtn'), msg = $('#couponMsg');
    if (coupon) { removeCoupon(); input.value = ''; render(); return; }
    const code = input.value.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return say(msg, 'bad', 'Enter a valid coupon code.');
    if (!PaymentAPI.hasBackend()) {
      return say(msg, 'warn', 'Coupon checking is not active yet, so no discount has been applied. Contact us about your code.');
    }
    busy(btn, true, 'Checking…');
    try {
      const reply = await PaymentAPI.validateCoupon(code, payOption());
      busy(btn, false);
      if (reply.valid && reply.discount > 0) {
        coupon = { code, discount: Number(reply.discount) };
        input.readOnly = true;
        btn.textContent = 'Remove';
        say(msg, 'good', `${code} applied. You save ${rupees(coupon.discount)}.`);
      } else say(msg, 'bad', reply.message || 'This coupon code is not valid.');
    } catch {
      busy(btn, false);
      say(msg, 'bad', 'We could not check the code. Please try again.');
    }
    render();
  }
  $('#couponBtn').addEventListener('click', applyCoupon);
  $('#couponInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyCoupon(); } });

  /* ---------- PhonePe QR: submit the reference for verification (never marks as paid) ---------- */
  $('#qrBtn').addEventListener('click', async e => {
    const btn = e.currentTarget, msg = $('#qrMsg');
    msg.hidden = true;
    if (!validate(['name', 'email', 'phone', 'utr'])) return;
    const details = { ...student(), orderId, amount: amountDue(), utr: form.utr.value.replace(/\s/g, '') };
    busy(btn, true, 'Sending…');
    try {
      const reply = await PaymentAPI.submitQrReference(details);
      const id = reply.orderId || orderId;
      store.set('edx-order-' + id, { amount: details.amount, plan: PRICING.plan, submitted: true });
      store.set('edx-ref', null); // next checkout gets a fresh reference
      location.href = 'payment-status.html?order=' + encodeURIComponent(id);
    } catch {
      busy(btn, false);
      say(msg, 'bad', `We could not send your details. Do not pay again. Email ${PAY_CONFIG.email} or call ${PAY_CONFIG.phoneText} with reference ${orderId} and your UTR.`);
    }
  });

  /* ---------- online gateway ---------- */
  if (!PaymentAPI.hasBackend()) {
    $('#gatewayOff').hidden = false;
    $('#onlineBtn').disabled = true;
  }
  $('#onlineBtn').addEventListener('click', async e => {
    const btn = e.currentTarget, msg = $('#onlineMsg');
    msg.hidden = true;
    if (!validate(['name', 'email', 'phone'])) return;
    busy(btn, true, 'Opening secure payment…');
    try {
      const reply = await PaymentAPI.createOrder({ ...student(), channel: form.channel.value });
      const url = new URL(reply.checkoutUrl);
      if (url.protocol !== 'https:') throw new Error('Unsafe payment address');
      store.set('edx-order-' + reply.orderId, { amount: amountDue(), plan: PRICING.plan });
      location.href = url.href;
    } catch {
      busy(btn, false);
      say(msg, 'bad', 'We could not start the payment. You have not been charged. Please try again.');
    }
  });

  form.addEventListener('submit', e => e.preventDefault());

  /* ---------- mobile menu + starting choices ---------- */
  const wanted = { UPI: 'upi', Debit: 'debit', Credit: 'credit', Net: 'netbanking' }[params.get('method')];
  if (wanted) { form.channel.value = wanted; show('online'); } else show('qr');
  render();
})();
