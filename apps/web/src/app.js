// StockSmart web app: plain HTML + vanilla JS. Hash routes (#/products, #/sales/<id>, ...).
// Look and motion live in src/ui (design tokens, components, effects).
import {
  ADJUSTMENT_REASON_LABELS,
  GST_RATES,
  INDIAN_STATES,
  MOVEMENT_TYPE_LABELS,
  PAYMENT_METHODS,
  PURCHASE_ORDER_STATUSES,
  RESTOCK_PLAN_STATUSES,
  ROLE_PERMISSIONS,
  ROLES,
  UNITS,
  calculateInvoiceTotals,
  calculateLine,
} from '@ims/shared';
import {
  closeNav,
  collapseButton,
  enter,
  isGroupClosed,
  pageHead,
  initEffects,
  placeNavIndicator,
  resetEnter,
  reveal,
  skeleton,
  themeToggle,
} from './ui/effects.js';
import { ask } from './ui/dialog.js';
import { icon } from './ui/icons.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const main = $('#main');

// ---------------------------------------------------------------------------
// API client: access token in memory, refresh cookie renews it.

let token = null;
let user = null;
let settings = null;
/** Bumped on every navigation; answers that arrive for an older page are dropped. */
let routeSeq = 0;
class StaleError extends Error {}

async function readJson(res) {
  if (res.status === 204) return undefined;
  return res.json().catch(() => undefined);
}

function apiError(res, body) {
  const e = body?.error;
  let text = e?.message ?? res.statusText ?? 'Request failed';
  if (Array.isArray(e?.details) && e.details.length) {
    text +=
      ' — ' +
      e.details
        .map((d) => (d.path?.length ? `${d.path.join('.')}: ` : '') + (d.message ?? ''))
        .join('; ');
  }
  const err = new Error(text);
  err.status = res.status;
  err.code = e?.code;
  return err;
}

async function refreshSession(retry = true) {
  const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
  const body = await readJson(res);
  if (!res.ok) {
    const err = apiError(res, body);
    if (err.code === 'REFRESH_RACE' && retry) {
      await new Promise((r) => setTimeout(r, 250));
      return refreshSession(false);
    }
    throw err;
  }
  token = body.accessToken;
  user = body.user;
  return body;
}

let refreshing = null;
function refreshOnce() {
  refreshing ??= refreshSession().finally(() => (refreshing = null));
  return refreshing;
}

async function api(path, { method = 'GET', body, blob = false } = {}) {
  const seq = routeSeq;
  const send = () =>
    fetch('/api' + path, {
      method,
      credentials: 'include',
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  let res = await send();
  if (res.status === 401 && !path.startsWith('/auth/')) {
    try {
      await refreshOnce();
    } catch {
      token = null;
      user = null;
      go('/login');
      throw new Error('Session expired, sign in again');
    }
    res = await send();
  }
  if (blob && res.ok) return res.blob();
  const data = await readJson(res);
  // The user has moved to another page: don't let this answer redraw the screen.
  if (seq !== routeSeq) throw new StaleError('stale');
  if (!res.ok) throw apiError(res, data);
  return data;
}

/** Fetches a PDF/CSV with the user's token and opens/downloads it. */
async function download(path, filename) {
  const blob = await api(path, { blob: true });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  if (filename) a.download = filename;
  else a.target = '_blank';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ---------------------------------------------------------------------------
// Helpers

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
/** Money in paise -> "₹1,23,456.78" (Indian digit grouping). */
const MONEY = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rs = (p) => (p == null ? '' : '₹' + MONEY.format(p / 100));
/** One GST figure instead of the CGST / SGST / IGST split. */
const gst = (x) => (x.cgst ?? 0) + (x.sgst ?? 0) + (x.igst ?? 0);
const rupeesValue = (p) => (p == null ? '' : (p / 100).toFixed(2));
const toPaise = (v) => (v === '' || v == null ? undefined : Math.round(parseFloat(v) * 100));
const num = (v) => (v === '' || v == null ? undefined : Number(v));
const dt = (s) => (s ? new Date(s).toLocaleString('en-IN') : '');
const day = (s) => (s ? new Date(s).toLocaleDateString('en-IN') : '');
const yesNo = (b) => (b ? 'yes' : 'no');
/** Small coloured pill. kind: ok | low | out | muted. */
const badge = (text, kind) => `<span class="badge ${esc(kind)}">${esc(text)}</span>`;
const poStatusKind = {
  draft: 'muted',
  ordered: 'info',
  partially_received: 'low',
  received: 'ok',
  cancelled: 'out',
};
const poBadge = (o) =>
  badge(o.status.replace('_', ' '), poStatusKind[o.status] ?? 'muted') +
  (o.overdue ? ' ' + badge('overdue', 'out') : '');
const restockKind = { reorder: 'out', watch: 'low', ordered: 'info', ok: 'ok' };
const restockBadge = (s) => badge(s, restockKind[s] ?? 'muted');
const planKind = { draft: 'info', confirmed: 'ok', cancelled: 'out', expired: 'muted' };
const planBadge = (s) => badge(s, planKind[s] ?? 'muted');
const saleKind = {
  completed: 'ok',
  partially_returned: 'low',
  returned: 'out',
  cancelled: 'muted',
};
const saleBadge = (s) => badge(s.replaceAll('_', ' '), saleKind[s] ?? 'muted');
const activeBadge = (b) => badge(yesNo(b), b ? 'ok' : 'muted');
const stockBadge = (s) => badge(s, s === 'ok' ? 'ok' : s === 'low' ? 'low' : 'out');
const can = (p) => !!user && ROLE_PERMISSIONS[user.role].has(p);
const newRef = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');

/** cols: [label, row => value, raw?]. Values are escaped unless raw is true. */
function table(rows, cols, empty = 'Nothing here.') {
  if (!rows?.length) return `<p class="empty">${esc(empty)}</p>`;
  return `<div class="table-wrap"><table><tr>${cols.map((c) => `<th>${esc(c[0])}</th>`).join('')}</tr>${rows
    .map(
      (r, i) =>
        `<tr>${cols.map((c) => `<td>${c[2] ? c[1](r, i) : esc(c[1](r, i))}</td>`).join('')}</tr>`,
    )
    .join('')}</table></div>`;
}

/** Two-column key/value table. */
function fields(pairs) {
  return table(
    pairs.filter((p) => p[1] !== undefined && p[1] !== null && p[1] !== ''),
    [
      ['Field', (p) => p[0]],
      ['Value', (p) => p[1]],
    ],
  );
}

const link = (href, text) => `<a href="#${esc(href)}">${esc(text)}</a>`;
const options = (list, selected, blank) =>
  (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') +
  list
    .map((o) => {
      const [value, label] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(value)}"${String(value) === String(selected ?? '') ? ' selected' : ''}>${esc(label)}</option>`;
    })
    .join('');
const stateOptions = (selected, blank) =>
  options(
    INDIAN_STATES.map((s) => [s.code, `${s.code} ${s.name}`]),
    selected,
    blank,
  );

/** Toast message. Successes fade after a few seconds; errors stay until clicked. */
let sayTimer = 0;
function say(text, isError = false) {
  const msg = $('#msg');
  clearTimeout(sayTimer);
  msg.textContent = text ? (isError ? 'Error: ' : '') + text : '';
  msg.className = isError ? 'error' : '';
  if (!text) return;
  void msg.offsetWidth; // restart the entrance animation
  if (!isError) sayTimer = setTimeout(hideSay, 5000);
}
function hideSay() {
  const msg = $('#msg');
  if (!msg.textContent) return;
  msg.classList.add('leaving');
  sayTimer = setTimeout(() => {
    msg.textContent = '';
    msg.className = '';
  }, 300);
}
$('#msg').addEventListener('click', hideSay);

function show(html) {
  main.innerHTML = html;
  pageHead(main);
  enter(main, location.hash.split('?')[0]);
}

let flash = null;
/** Navigate and show a message once the next page has rendered. */
function goSay(path, text) {
  flash = text;
  go(path);
}

function go(path) {
  const target = '#' + path;
  if (location.hash === target) route();
  else location.hash = target;
}
const reload = () => route();

/** Runs fn and reports errors in the message line. */
async function attempt(fn) {
  try {
    say('');
    await fn();
  } catch (err) {
    if (!(err instanceof StaleError)) say(err.message, true);
  }
}

function onSubmit(sel, fn) {
  const form = $(sel);
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(form));
    attempt(() => fn(fd, form, e.submitter));
  });
}

function onClick(sel, fn) {
  $$(sel).forEach((el) => el.addEventListener('click', (e) => attempt(() => fn(el, e))));
}

/** Filter form that rewrites the query string of the current route. */
function filterForm(base, q, inner) {
  return `<form id="filters">${inner} <button>Filter</button> <a href="#${esc(base)}">reset</a></form>`;
}
function bindFilters(base) {
  onSubmit('#filters', (fd) => {
    const params = new URLSearchParams(Object.entries(fd).filter(([, v]) => v !== ''));
    go(base + (params.size ? '?' + params : ''));
  });
}

function pager(res, base, q) {
  const pages = Math.max(1, Math.ceil(res.total / res.pageSize));
  const at = (p) => {
    const params = new URLSearchParams(q);
    params.set('page', p);
    return base + '?' + params;
  };
  const first = res.total ? (res.page - 1) * res.pageSize + 1 : 0;
  const last = Math.min(res.total, res.page * res.pageSize);
  const info = `<span class="pager-info">${res.total ? `Showing ${first}–${last} of ${res.total}` : 'No results'}</span>`;
  if (pages <= 1) return `<nav class="pager" aria-label="Pages">${info}</nav>`;
  // First, last, and the pages around the current one; gaps become "…".
  const shown = [...new Set([1, pages, res.page - 1, res.page, res.page + 1])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  const items = [];
  shown.forEach((n, i) => {
    if (i && n - shown[i - 1] > 1)
      items.push('<span class="pager-gap" aria-hidden="true">…</span>');
    items.push(
      n === res.page
        ? `<span class="pager-page current" aria-current="page">${n}</span>`
        : `<a class="pager-page" href="#${esc(at(n))}" aria-label="Page ${n}">${n}</a>`,
    );
  });
  const step = (n, ok, label, ic) =>
    ok
      ? `<a class="pager-step" href="#${esc(at(n))}">${ic === 'prev' ? icon('prev', 16) : ''}<span>${label}</span>${ic === 'next' ? icon('next', 16) : ''}</a>`
      : `<span class="pager-step disabled" aria-disabled="true">${ic === 'prev' ? icon('prev', 16) : ''}<span>${label}</span>${ic === 'next' ? icon('next', 16) : ''}</span>`;
  return `<nav class="pager" aria-label="Pages">${info}<div class="pager-pages">${step(res.page - 1, res.page > 1, 'Previous', 'prev')}${items.join('')}${step(res.page + 1, res.page < pages, 'Next', 'next')}</div></nav>`;
}

const qp = (q, extra = {}) => {
  const params = new URLSearchParams(q);
  for (const [k, v] of Object.entries(extra)) params.set(k, v);
  return params.toString();
};

async function getSettings() {
  settings ??= (await api('/settings')).settings;
  return settings;
}

// ---------------------------------------------------------------------------
// Product line builder (POS, purchase orders, stock adjustments):
// type a SKU / barcode / name, pick a match, it calls onPick(product).

function pickerHtml(id) {
  return `<form id="${id}">Product (SKU, barcode or name): <input name="code" autocomplete="off"> <button>Add</button></form><div id="${id}-matches"></div>`;
}

function bindPicker(id, onPick) {
  const matches = $(`#${id}-matches`);
  onSubmit(`#${id}`, async (fd, form) => {
    const code = fd.code.trim();
    if (!code) return;
    matches.innerHTML = '';
    let product;
    try {
      product = (await api(`/products/lookup?code=${encodeURIComponent(code)}`)).product;
    } catch (err) {
      if (err.status !== 404) throw err;
    }
    if (!product) {
      const res = await api(`/products?${new URLSearchParams({ search: code, pageSize: 10 })}`);
      if (res.data.length === 1) product = res.data[0];
      else if (!res.data.length) throw new Error('No product found');
      else {
        matches.innerHTML =
          'Pick one: ' +
          res.data
            .map(
              (p, i) => `<button type="button" data-i="${i}">${esc(p.sku)} ${esc(p.name)}</button>`,
            )
            .join(' ');
        matches.querySelectorAll('button').forEach((b) =>
          b.addEventListener('click', () =>
            attempt(async () => {
              matches.innerHTML = '';
              form.reset();
              await onPick(res.data[b.dataset.i]);
            }),
          ),
        );
        return;
      }
    }
    form.reset();
    await onPick(product);
  });
}

// ---------------------------------------------------------------------------
// Pages

// Public landing page (#/welcome): no login needed.
const brand = () =>
  `<a class="brand" href="#/welcome"><span class="brand-mark">${icon('logo', 18)}</span><span class="brand-name">StockSmart</span></a>`;

async function welcomePage() {
  $('#nav').innerHTML = '';
  const covers = [
    [
      'pos',
      'Billing at the counter',
      'Scan or search a product, take cash, card or UPI, and print a GST invoice.',
    ],
    [
      'inventory',
      'Stock that keeps itself current',
      'Every sale, return and delivery updates the count. Adjustments are logged with a reason.',
    ],
    [
      'purchases',
      'Purchase orders',
      'Order from suppliers, then receive the delivery into stock in one step.',
    ],
    [
      'restock',
      'Reorder suggestions',
      'Forecasts from your own sales show what to buy, how much, and when.',
    ],
    ['reports', 'Reports', 'Sales, profit, GST and stock for any date range.'],
    [
      'assistant',
      'Ask in plain words',
      'The assistant answers questions about your shop and can draft a restock plan.',
    ],
  ];
  const lines = [
    ['Basmati rice 5kg', '1 × 620.00', '620.00'],
    ['Toor dal 1kg', '2 × 142.00', '284.00'],
    ['Sunflower oil 1L', '1 × 185.00', '185.00'],
    ['Tea 250g', '1 × 220.00', '220.00'],
  ];
  const row = (a, b, small = '') =>
    `<div class="rc-row"><span>${a}${small ? `<br><small>${small}</small>` : ''}</span><span>${b}</span></div>`;
  show(`<div class="lp">
<header class="lp-bar">
  ${brand()}
  <div class="lp-bar-right">${themeToggle()}<a class="btn" href="#/login">Sign in</a></div>
</header>

<div class="lp-hero">
  <div class="lp-hero-copy">
    <h1>Know what's on the shelf before the customer asks.</h1>
    <p class="lead">StockSmart bills at the counter with GST worked out, takes stock off the shelf as each sale goes through, and tells you what to reorder before you run out.</p>
    <div class="lp-cta">
      <a class="btn btn-lg" href="#/login">Sign in</a>
      <button type="button" class="secondary btn-lg" id="see-covers">See what it covers</button>
    </div>
    <ul class="lp-facts">
      <li><strong>GST invoices</strong>tax worked out on every bill</li>
      <li><strong>Cash, card, UPI</strong>split on one bill</li>
      <li><strong>Three roles</strong>admin, manager, cashier</li>
    </ul>
  </div>
  <div class="till" aria-hidden="true">
    <div class="till-slot"></div>
    <div class="receipt-clip"><div class="receipt-shadow"><div class="receipt">
      <div class="rc-head"><strong>Sharma General Store</strong><small>Andheri East, Mumbai</small><small>Tax invoice INV-2026-01842</small></div>
      <div class="rc-lines">${lines.map(([n, q, a]) => row(n, a, q)).join('')}</div>
      <div class="rc-tax">${row('Taxable value', '1,246.67')}${row('GST 5%', '62.33')}</div>
      <div class="rc-total"><span>Total</span><span>₹1,309.00</span></div>
      <div class="rc-foot"><span class="rc-paid">PAID BY UPI</span><br>Thank you, visit again</div>
    </div></div></div>
    <div class="stock-note"><span class="lp-icon">${icon('inventory', 18)}</span><span><strong>Toor dal 1kg</strong><small><s>24</s> <b>22</b> left on the shelf</small></span></div>
  </div>
</div>

<div class="lp-covers" id="covers">
  <div class="lp-covers-head">
    <h2>What StockSmart covers</h2>
    <p>One login for the counter, the stockroom and the back office. Each person sees only what their role allows.</p>
  </div>
  <ul class="covers reveal">
    ${covers.map(([ic, title, text]) => `<li><span class="lp-icon">${icon(ic, 20)}</span><div><h3>${title}</h3><p>${text}</p></div></li>`).join('')}
  </ul>
</div>

<footer class="lp-foot"><span>StockSmart &copy; 2026</span><a href="#/login">Sign in</a></footer>
</div>`);
  $('#see-covers').addEventListener('click', () =>
    $('#covers').scrollIntoView({ behavior: 'smooth', block: 'start' }),
  );
  reveal(main);
}

async function loginPage() {
  $('#nav').innerHTML = '';
  show(`<div class="auth">
<div class="auth-top">${brand()}${themeToggle()}</div>
<div class="auth-shell">
  <div class="auth-inner">
    <h1>Sign in</h1>
    <p class="sub">Use the account your admin set up for you.</p>
    <form id="login">
      <div class="field">${icon('mail', 17)}<input name="email" type="email" placeholder="Email" required autocomplete="username"></div>
      <div class="field">${icon('lock', 17)}<input name="password" type="password" placeholder="Password" required autocomplete="current-password"><button type="button" id="toggle-pw" class="eye" aria-label="Show or hide password">${icon('eye', 17)}</button></div>
      <button class="auth-submit">Sign in</button>
    </form>
  </div>
  <p class="auth-foot">No account yet? Ask your shop admin to create one.</p>
</div>
</div>`);
  $('#toggle-pw').addEventListener('click', () => {
    const pw = $('#login [name=password]');
    pw.type = pw.type === 'password' ? 'text' : 'password';
  });
  onSubmit('#login', async (fd, form) => {
    const btn = form.querySelector('.auth-submit');
    btn.classList.add('is-loading');
    try {
      const res = await api('/auth/login', { method: 'POST', body: fd });
      token = res.accessToken;
      user = res.user;
      go('/');
    } finally {
      btn.classList.remove('is-loading');
    }
  });
}

function home() {
  go(can('reports:read') ? '/dashboard' : can('sales:create') ? '/pos' : '/products');
}

/** "▲ 13.6% vs ₹4,24,435.00": change against the previous period. upGood
 *  says whether a rise is good news (null = neither), which picks the colour. */
function delta(cur, prev, upGood, money) {
  const was = money ? rs(prev) : String(prev);
  if (!prev || Math.abs(((cur - prev) / Math.abs(prev)) * 100) < 0.05) {
    const text = !prev && cur ? 'New this period' : 'No change';
    return `<small class="delta flat"><span class="delta-chip">${text}</span> vs ${esc(was)}</small>`;
  }
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  const up = pct > 0;
  const tone = upGood === null ? 'flat' : up === upGood ? 'good' : 'bad';
  return `<small class="delta ${tone}"><span class="delta-chip"><span aria-hidden="true">${up ? '▲' : '▼'}</span><span class="sr-only">${up ? 'Up' : 'Down'}</span> ${Math.abs(pct).toFixed(1)}%</span> vs ${esc(was)}</small>`;
}

const COMPACT = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const localDate = (s) => new Date(s + 'T00:00');
const shortDay = (s) =>
  localDate(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const longDay = (s) =>
  localDate(s).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** 1, 2, 2.5 or 5 times a power of ten: clean axis steps. */
function niceStep(x) {
  if (!(x > 0)) return 1;
  const e = 10 ** Math.floor(Math.log10(x));
  const f = x / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

/** Column chart of net sales per day, single series, with hover tooltips. */
function salesChart(daily) {
  if (!daily.length) return '<p class="empty">No sales in this period.</p>';
  const vals = daily.map((r) => r.netSales / 100);
  const max = Math.max(...vals, 0);
  const step = niceStep(max / 4);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = [];
  for (let v = 0; v <= top + step / 1000; v += step) ticks.push(v);
  const peak = vals.indexOf(max);
  const every = Math.ceil(daily.length / 8);
  const cols = daily
    .map((r, i) => {
      const h = (Math.max(0, vals[i]) / top) * 100;
      const sub = `${rs(r.netSales)} net sales, ${r.bills} bills`;
      return `<div class="col${i === peak && max > 0 ? ' peak' : ''}" tabindex="0" data-tip="${esc(longDay(r.date))}" data-tip-sub="${esc(sub)}" aria-label="${esc(`${longDay(r.date)}: ${sub}`)}"><i style="height:${h.toFixed(2)}%;--n:${i}">${i === peak && max > 0 ? `<b>₹${COMPACT.format(max)}</b>` : ''}</i></div>`;
    })
    .join('');
  const xs = daily
    .map((r, i) => {
      const k = (daily.length - 1 - i) / every;
      // Every other label is dropped on narrow screens.
      return `<span${k % 2 ? ' class="alt"' : ''}>${Number.isInteger(k) ? esc(shortDay(r.date)) : ''}</span>`;
    })
    .join('');
  return `<div class="chart" role="group" aria-label="Net sales by day">
<div class="chart-plot">
  <div class="chart-grid" aria-hidden="true">${ticks.map((v) => `<div class="gl" style="bottom:${((v / top) * 100).toFixed(2)}%"><span>₹${COMPACT.format(v)}</span></div>`).join('')}</div>
  <div class="chart-cols">${cols}</div>
</div>
<div class="chart-x" aria-hidden="true">${xs}</div>
</div>`;
}

const PAY_ORDER = ['cash', 'upi', 'card'];
const PAY_NAME = { cash: 'Cash', upi: 'UPI', card: 'Card' };

/** One bar split by payment method, with a legend that carries the amounts. */
function paymentSplit(payments) {
  const total = payments.reduce((n, r) => n + r.amount, 0);
  if (!total) return '<p class="empty">No payments in this period.</p>';
  const rank = (m) => (PAY_ORDER.includes(m) ? PAY_ORDER.indexOf(m) : PAY_ORDER.length);
  const rows = [...payments].sort((a, b) => rank(a.method) - rank(b.method));
  const name = (m) => PAY_NAME[m] ?? m;
  const kind = (m) => (PAY_ORDER.includes(m) ? m : 'other');
  const pct = (a) => {
    const v = (a / total) * 100;
    return v.toFixed(v < 10 ? 1 : 0) + '%';
  };
  const segs = rows
    .filter((r) => r.amount > 0)
    .map((r) => {
      const share = (r.amount / total) * 100;
      const sub = `${rs(r.amount)} (${pct(r.amount)}), ${r.bills} bills`;
      return `<div class="seg pay-${kind(r.method)}" style="flex-grow:${share.toFixed(3)}" tabindex="0" data-tip="${esc(name(r.method))}" data-tip-sub="${esc(sub)}" aria-label="${esc(`${name(r.method)}: ${sub}`)}">${share >= 12 ? `<span>${pct(r.amount)}</span>` : ''}</div>`;
    })
    .join('');
  const legend = rows
    .map(
      (r) =>
        `<li><i class="sw pay-${kind(r.method)}" aria-hidden="true"></i><span class="lg-name">${esc(name(r.method))}</span><span class="lg-amt">${rs(r.amount)}</span><span class="lg-bills">${r.bills} bills</span></li>`,
    )
    .join('');
  return `<div class="split" role="group" aria-label="Takings by payment method">${segs}</div><ul class="split-legend">${legend}</ul>`;
}

async function dashboardPage(_m, q) {
  const res = await api(`/reports/dashboard?${new URLSearchParams(q)}`);
  const d = res.dashboard;
  const t = d.totals;
  const p = d.previousTotals;
  const alerts = can('forecast:read') ? (await api('/restock/alerts')).alerts : null;
  // [label, now, before, money?, is a rise good news?]
  const totalsRows = [
    ['Bills', t.bills, p.bills, false, true],
    ['Gross sales', t.grossSales, p.grossSales, true, true],
    ['Refunds', t.refunds, p.refunds, true, false],
    ['Net sales', t.netSales, p.netSales, true, true],
    ['Net taxable', t.netTaxable, p.netTaxable, true, true],
    ['GST', t.netTax, p.netTax, true, null],
    ['Cost of goods', t.costOfGoods, p.costOfGoods, true, false],
    ['Gross profit', t.grossProfit, p.grossProfit, true, true],
    ['Average bill', t.averageBill, p.averageBill, true, true],
  ].filter((r) => r[1] !== undefined);
  show(`<h1>Dashboard</h1>
<p>${esc(d.period.from)} to ${esc(d.period.to)} (compared with ${esc(d.previous.from)} to ${esc(d.previous.to)})</p>
${filterForm('/dashboard', q, `From <input type="date" name="from" value="${esc(q.get('from'))}"> To <input type="date" name="to" value="${esc(q.get('to'))}">`)}
<div class="bento">
${totalsRows
  .map(([label, now, before, money, upGood]) => {
    const size = label === 'Net sales' ? ' hero' : label === 'Gross profit' ? ' wide' : '';
    return `<div class="stat${size}"><span class="label">${esc(label)}</span><strong>${money ? rs(now) : now}</strong>${delta(now, before, upGood, money)}</div>`;
  })
  .join('')}
${
  alerts
    ? `<div class="alert-box wide"><span class="label">Restock alerts</span><br>Reorder: <b>${alerts.reorder}</b> &middot; Running out: <b>${alerts.runningOut}</b> &middot; Out of stock: <b>${alerts.outOfStock}</b><br>${link('/restock', 'Smart restock')}${alerts.openPlan ? ' | Open plan: ' + link('/restock/plans/' + alerts.openPlan.id, alerts.openPlan.planNumber) : ''}</div>`
    : ''
}
  <div class="stat"><span class="label">Value at cost</span><strong>${rs(d.stock.costValue)}</strong></div>
  <div class="stat"><span class="label">Value at selling price</span><strong>${rs(d.stock.retailValue)}</strong></div>
  <div class="stat"><span class="label">Products</span><strong>${d.stock.products}</strong></div>
  <div class="stat warn"><span class="label">Low stock</span><strong>${d.stock.lowStock}</strong></div>
  <div class="stat bad"><span class="label">Out of stock</span><strong>${d.stock.outOfStock}</strong></div>
<section class="tile full chart-tile"><h2>Net sales by day</h2>
${salesChart(d.daily)}
${
  d.daily.length
    ? `<details class="table-view"><summary>Show as table</summary>${table(d.daily, [
        ['Date', (r) => shortDay(r.date)],
        ['Bills', (r) => r.bills],
        ['Net sales', (r) => rs(r.netSales)],
        ['Refunds', (r) => rs(r.refunds)],
      ])}</details>`
    : ''
}</section>
<section class="tile wide"><h2>Payments</h2>
${paymentSplit(d.payments)}</section>
<section class="tile wide"><h2>Top products</h2>
${table(d.topProducts, [
  ['Product', (r) => link('/products/' + r.product.id, r.product.name), true],
  ['Qty', (r) => `${r.quantity} ${r.product.unit}`],
  ['Sales', (r) => rs(r.sales)],
  ['Profit', (r) => rs(r.profit)],
])}</section>
<section class="tile full"><h2>Needs restock</h2>
${table(d.stock.needsRestock, [
  ['Product', (r) => link('/products/' + r.id, r.name), true],
  ['Stock', (r) => `${r.stock} ${r.unit}`],
  ['Reorder level', (r) => r.reorderLevel],
  ['On order', (r) => r.onOrder],
])}</section>
</div>`);
  bindFilters('/dashboard');
}

// --- POS -------------------------------------------------------------------

const pos = { lines: [], customer: null, customers: [], clientRef: newRef(), last: null };

async function posPage() {
  const shop = await getSettings();
  show(`<h1>Point of sale</h1>
${pos.last ? `<div class="last-bill">Last bill: ${link('/sales/' + pos.last.id, pos.last.invoiceNumber)} total <b>${rs(pos.last.grandTotal)}</b> <button id="last-pdf">Print invoice PDF</button></div>` : ''}
<div class="pos">
<div class="pos-left">
${pickerHtml('pos-add')}
<h2>Cart</h2>
<div id="cart"></div>
</div>
<div class="pos-right">
<h2>Customer</h2>
<form id="cust-find">Search (name/phone): <input name="search"> <button>Find</button></form>
<p>Customer: <select id="cust">${options(
    pos.customers.map((c) => [c.id, `${c.name} ${c.phone ?? ''} ${c.stateCode ?? ''}`]),
    pos.customer?.id,
    'Walk-in customer',
  )}</select> ${link('/customers?new=1', 'add customer')}</p>
<h2>Payment</h2>
<form id="pay" class="pay-form">
  <p>Cash <input name="cash" type="number" step="0.01" min="0"></p>
  <p>Card <input name="card" type="number" step="0.01" min="0"> ref <input name="cardRef"></p>
  <p>UPI <input name="upi" type="number" step="0.01" min="0"> ref <input name="upiRef"></p>
  <p>Notes <input name="notes"></p>
  <div class="quick"><button type="button" id="fill-cash">All cash</button> <button type="button" id="fill-upi">All UPI</button> <button type="button" id="fill-card">All card</button></div>
  <button class="charge">Charge</button>
  <button type="button" id="clear" class="danger">Clear bill</button>
</form>
</div>
</div>`);

  const interState = () => !!pos.customer?.stateCode && pos.customer.stateCode !== shop.stateCode;
  const totals = () => {
    const amounts = pos.lines.map((l) =>
      calculateLine(
        {
          unitPrice: l.product.sellingPrice,
          quantity: l.quantity,
          discount: l.discount,
          gstRate: l.product.gstRate,
          taxInclusive: l.product.taxInclusive,
        },
        interState(),
      ),
    );
    return { amounts, totals: calculateInvoiceTotals(amounts) };
  };

  const renderCart = () => {
    let calc;
    try {
      calc = totals();
    } catch (err) {
      say(err.message, true);
      calc = null;
    }
    $('#cart').innerHTML =
      table(
        pos.lines,
        [
          ['Product', (l) => `${l.product.sku} ${l.product.name}`],
          ['Stock', (l) => l.product.stock],
          [
            'Price',
            (l) => rs(l.product.sellingPrice) + (l.product.taxInclusive ? ' incl GST' : ' + GST'),
          ],
          ['GST %', (l) => l.product.gstRate],
          [
            'Qty',
            (l, i) =>
              `<input data-qty="${i}" type="number" step="any" min="0" value="${l.quantity}" size="6"> ${esc(l.product.unit)}`,
            true,
          ],
          [
            'Discount ₹',
            (l, i) =>
              `<input data-disc="${i}" type="number" step="0.01" min="0" value="${rupeesValue(l.discount)}" size="6">`,
            true,
          ],
          ['Line total', (_l, i) => (calc ? rs(calc.amounts[i].total) : '?')],
          ['', (_l, i) => `<button data-rm="${i}" class="danger small">remove</button>`, true],
        ],
        'Cart is empty.',
      ) +
      (calc && pos.lines.length
        ? `<div class="bill-total"><span class="breakdown"><span>Taxable ${rs(calc.totals.taxable)}</span><span>GST ${rs(gst(calc.totals))}</span></span><span class="grand">Total <b>${rs(calc.totals.grandTotal)}</b></span></div>`
        : '');
    $$('[data-qty]').forEach((el) =>
      el.addEventListener('change', () => {
        pos.lines[el.dataset.qty].quantity = Number(el.value);
        renderCart();
      }),
    );
    $$('[data-disc]').forEach((el) =>
      el.addEventListener('change', () => {
        pos.lines[el.dataset.disc].discount = toPaise(el.value) ?? 0;
        renderCart();
      }),
    );
    $$('[data-rm]').forEach((el) =>
      el.addEventListener('click', () => {
        pos.lines.splice(Number(el.dataset.rm), 1);
        renderCart();
      }),
    );
  };
  renderCart();

  bindPicker('pos-add', (product) => {
    const existing = pos.lines.find((l) => l.product.id === product.id);
    if (existing) existing.quantity += 1;
    else pos.lines.push({ product, quantity: 1, discount: 0 });
    renderCart();
  });

  onSubmit('#cust-find', async (fd) => {
    const res = await api(`/customers?${new URLSearchParams({ search: fd.search, pageSize: 20 })}`);
    pos.customers = res.data;
    $('#cust').innerHTML = options(
      res.data.map((c) => [c.id, `${c.name} ${c.phone ?? ''} ${c.stateCode ?? ''}`]),
      undefined,
      'Walk-in customer',
    );
    pos.customer = null;
    if (!res.data.length) say('No customers found');
    renderCart();
  });
  $('#cust').addEventListener('change', (e) => {
    pos.customer = pos.customers.find((c) => c.id === e.target.value) ?? null;
    renderCart();
  });

  const fill = (method) => {
    const form = $('#pay');
    for (const m of PAYMENT_METHODS) form.elements[m].value = '';
    form.elements[method].value = rupeesValue(totals().totals.grandTotal);
  };
  onClick('#fill-cash', () => fill('cash'));
  onClick('#fill-upi', () => fill('upi'));
  onClick('#fill-card', () => fill('card'));
  onClick('#clear', () => {
    pos.lines = [];
    pos.customer = null;
    pos.clientRef = newRef();
    posPage();
  });
  onClick('#last-pdf', () => download(`/sales/${pos.last.id}/invoice.pdf`));

  onSubmit('#pay', async (fd) => {
    if (!pos.lines.length) throw new Error('Cart is empty');
    const payments = [];
    if (toPaise(fd.cash)) payments.push({ method: 'cash', amount: toPaise(fd.cash) });
    if (toPaise(fd.card))
      payments.push({ method: 'card', amount: toPaise(fd.card), reference: fd.cardRef });
    if (toPaise(fd.upi))
      payments.push({ method: 'upi', amount: toPaise(fd.upi), reference: fd.upiRef });
    const { totals: t } = totals();
    const paid = payments.reduce((a, p) => a + p.amount, 0);
    // Cash over the total is change for the customer, not part of the payment.
    const cash = payments.find((p) => p.method === 'cash');
    let change = 0;
    if (cash && paid > t.grandTotal && paid - t.grandTotal <= cash.amount) {
      change = paid - t.grandTotal;
      cash.amount -= change;
    }
    const res = await api('/sales', {
      method: 'POST',
      body: {
        items: pos.lines.map((l) => ({
          product: l.product.id,
          quantity: l.quantity,
          discount: l.discount,
        })),
        ...(pos.customer && { customer: pos.customer.id }),
        payments: payments.filter((p) => p.amount > 0),
        notes: fd.notes,
        clientRef: pos.clientRef,
      },
    });
    pos.last = res.sale;
    pos.lines = [];
    pos.customer = null;
    pos.clientRef = newRef();
    await posPage();
    say(
      `Billed ${res.sale.invoiceNumber}, total ${rs(res.sale.grandTotal)}${change ? `. Give change ${rs(change)}` : ''}`,
    );
  });
}

// --- Sales and returns -----------------------------------------------------

async function salesPage(_m, q) {
  const res = await api(`/sales?${q}`);
  show(`<h1>Sales</h1>
${filterForm('/sales', q, `From <input type="date" name="from" value="${esc(q.get('from'))}"> To <input type="date" name="to" value="${esc(q.get('to'))}"> Search <input name="search" value="${esc(q.get('search'))}"> Method <select name="method">${options(PAYMENT_METHODS, q.get('method'), 'any')}</select>`)}
<p class="sub">${res.summary.count} bills, <b>${rs(res.summary.total)}</b></p>
${table(res.data, [
  ['Invoice', (s) => link('/sales/' + s.id, s.invoiceNumber), true],
  ['Date', (s) => dt(s.soldAt)],
  ['Customer', (s) => s.customer?.name ?? 'Walk-in'],
  ['Items', (s) => s.itemCount],
  ['Tax', (s) => rs(s.totalTax)],
  ['Total', (s) => rs(s.grandTotal)],
  ['Paid by', (s) => s.paymentMethods.join(', ')],
  ['Status', (s) => saleBadge(s.status), true],
  ['Cashier', (s) => s.cashier?.name],
])}
${pager(res, '/sales', q)}`);
  bindFilters('/sales');
}

async function saleDetailPage([id]) {
  const { sale: s } = await api(`/sales/${id}`);
  const returnable = s.items.filter((i) => i.quantity - i.returnedQuantity > 0);
  show(`<h1>Sale ${esc(s.invoiceNumber)}</h1>
<div class="actions"><button id="pdf">Invoice PDF</button> ${link('/sales', 'all sales')}</div>
<p>${saleBadge(s.status)}</p>
<div class="bento">
  <div class="stat hero"><span class="label">Grand total</span><strong>${rs(s.grandTotal)}</strong><small>Taxable ${rs(s.taxable)}</small></div>
  <div class="stat"><span class="label">Items</span><strong>${s.items.length}</strong></div>
  <div class="stat bad"><span class="label">Refunded</span><strong>${rs(s.refundedTotal)}</strong></div>
  <div class="stat wide"><span class="label">Customer</span><strong>${esc(s.customer?.name ?? 'Walk-in')}</strong><small>${esc(dt(s.soldAt))}</small></div>
<section class="tile wide"><h2>Details</h2>${fields([
    ['Date', dt(s.soldAt)],
    ['Status', s.status],
    [
      'Customer',
      s.customer
        ? `${s.customer.name} ${s.customer.phone ?? ''} ${s.customer.gstin ?? ''}`
        : 'Walk-in',
    ],
    ['Place of supply', s.placeOfSupply],
    ['Cashier', s.cashier?.name],
    ['Gross', rs(s.gross)],
    ['Discount', rs(s.discount)],
    ['Taxable', rs(s.taxable)],
    ['GST', rs(gst(s))],
    ['Round off', rs(s.roundOff)],
    ['Grand total', rs(s.grandTotal)],
    ['Refunded', rs(s.refundedTotal)],
    ['Notes', s.notes],
  ])}</section>
<section class="tile wide"><h2>Payments</h2>
${table(s.payments, [
  ['Method', (p) => p.method],
  ['Amount', (p) => rs(p.amount)],
  ['Reference', (p) => p.reference],
])}</section>
<section class="tile full"><h2>Items</h2>
${table(s.items, [
  ['Product', (i) => `${i.product.sku} ${i.product.name}`],
  ['HSN', (i) => i.hsnCode],
  ['Qty', (i) => `${i.quantity} ${i.product.unit}`],
  ['Unit price', (i) => rs(i.unitPrice)],
  ['Discount', (i) => rs(i.discount)],
  ['GST %', (i) => i.gstRate],
  ['Taxable', (i) => rs(i.taxable)],
  ['Total', (i) => rs(i.total)],
  ['Returned', (i) => i.returnedQuantity],
])}</section>
<section class="tile full"><h2>Returns</h2>
${table(s.returns, [
  ['Credit note', (r) => link('/returns/' + r.id, r.returnNumber), true],
  ['Date', (r) => dt(r.returnedAt)],
  ['Refund', (r) => rs(r.totalRefund)],
])}</section>
</div>
${
  can('returns:create') && returnable.length
    ? `<h2>Return items</h2>
<form id="ret" class="form wide">
${table(returnable, [
  ['Product', (i) => `${i.product.sku} ${i.product.name}`],
  ['Can return', (i) => i.quantity - i.returnedQuantity],
  [
    'Qty to return',
    (i) =>
      `<input name="q_${esc(i.product.id)}" type="number" step="any" min="0" max="${i.quantity - i.returnedQuantity}" value="0">`,
    true,
  ],
  ['Back on shelf', (i) => `<input type="checkbox" name="r_${esc(i.product.id)}" checked>`, true],
])}
<p>Refund by <select name="refundMethod">${options(PAYMENT_METHODS, s.payments[0]?.method)}</select> Reference <input name="refundReference"></p>
<p>Reason <input name="reason" required size="40"></p>
<button>Process return</button>
</form>`
    : ''
}`);
  onClick('#pdf', () => download(`/sales/${s.id}/invoice.pdf`));
  onSubmit('#ret', async (fd) => {
    const items = returnable
      .map((i) => ({
        product: i.product.id,
        quantity: Number(fd['q_' + i.product.id] || 0),
        restock: fd['r_' + i.product.id] === 'on',
      }))
      .filter((i) => i.quantity > 0);
    const res = await api('/returns', {
      method: 'POST',
      body: {
        sale: s.id,
        items,
        refundMethod: fd.refundMethod,
        refundReference: fd.refundReference,
        reason: fd.reason,
        clientRef: newRef(),
      },
    });
    go('/returns/' + res.saleReturn.id);
  });
}

async function returnsPage(_m, q) {
  const res = await api(`/returns?${q}`);
  show(`<h1>Returns</h1>
<p class="sub">To return goods, open the sale (${link('/sales', 'sales')}) and use the return form there.</p>
${filterForm('/returns', q, `From <input type="date" name="from" value="${esc(q.get('from'))}"> To <input type="date" name="to" value="${esc(q.get('to'))}"> Search <input name="search" value="${esc(q.get('search'))}">`)}
<p class="sub">${res.summary.count} returns, <b>${rs(res.summary.total)}</b> refunded</p>
${table(res.data, [
  ['Credit note', (r) => link('/returns/' + r.id, r.returnNumber), true],
  ['Date', (r) => dt(r.returnedAt)],
  ['Invoice', (r) => link('/sales/' + r.sale.id, r.sale.invoiceNumber), true],
  ['Customer', (r) => r.customer?.name ?? 'Walk-in'],
  ['Items', (r) => r.itemCount],
  ['Refund', (r) => rs(r.totalRefund)],
  ['Method', (r) => r.refundMethod],
  ['Reason', (r) => r.reason],
])}
${pager(res, '/returns', q)}`);
  bindFilters('/returns');
}

async function returnDetailPage([id]) {
  const { saleReturn: r } = await api(`/returns/${id}`);
  show(`<h1>Return ${esc(r.returnNumber)}</h1>
<div class="actions"><button id="pdf">Credit note PDF</button></div>
${fields([
  ['Date', dt(r.returnedAt)],
  ['Invoice', r.sale.invoiceNumber],
  ['Sold at', dt(r.soldAt)],
  ['Customer', r.customer?.name ?? 'Walk-in'],
  ['Reason', r.reason],
  ['Refund method', r.refundMethod],
  ['Refund reference', r.refundReference],
  ['Taxable', rs(r.taxable)],
  ['GST', rs(gst(r))],
  ['Round off', rs(r.roundOff)],
  ['Total refund', rs(r.totalRefund)],
  ['Processed by', r.processedBy?.name],
])}
<p>${link('/sales/' + r.sale.id, 'Open sale ' + r.sale.invoiceNumber)}</p>
${table(r.items, [
  ['Product', (i) => `${i.product.sku} ${i.product.name}`],
  ['Qty', (i) => `${i.quantity} ${i.product.unit}`],
  ['GST %', (i) => i.gstRate],
  ['Total', (i) => rs(i.total)],
  ['Back on shelf', (i) => yesNo(i.restock)],
])}`);
  onClick('#pdf', () => download(`/returns/${r.id}/credit-note.pdf`));
}

// --- Products and categories ----------------------------------------------

async function productsPage(_m, q) {
  const [res, cats] = await Promise.all([api(`/products?${q}`), api('/categories')]);
  show(`<h1>Products</h1>
${can('products:write') ? `<p><a class="btn" href="#/products/new">${icon('plus', 16)}New product</a></p>` : ''}
${filterForm(
  '/products',
  q,
  `Search <input name="search" value="${esc(q.get('search'))}">
Category <select name="category">${options(
    cats.data.map((c) => [c.id, c.name]),
    q.get('category'),
    'all',
  )}</select>
Stock <select name="stock">${options(['ok', 'low', 'out'], q.get('stock'), 'any')}</select>
Status <select name="status">${options(['active', 'inactive', 'all'], q.get('status'))}</select>
Sort <select name="sort">${options(['name', '-name', 'sku', 'stock', '-stock', 'sellingPrice', '-sellingPrice', '-updatedAt'], q.get('sort'))}</select>`,
)}
<div class="bento">
  <div class="stat"><span class="label">Matching products</span><strong>${res.total}</strong></div>
  <div class="stat"><span class="label">Shown on this page</span><strong>${res.data.length}</strong></div>
  <div class="stat warn"><span class="label">Low (this page)</span><strong>${res.data.filter((p) => p.stockStatus === 'low').length}</strong></div>
  <div class="stat bad"><span class="label">Out (this page)</span><strong>${res.data.filter((p) => p.stockStatus === 'out').length}</strong></div>
<section class="tile full">
${table(res.data, [
  ['SKU', (p) => p.sku],
  ['Name', (p) => link('/products/' + p.id, p.name), true],
  ['Category', (p) => p.category?.name],
  ['Stock', (p) => `${p.stock} ${p.unit}`],
  ['Status', (p) => stockBadge(p.stockStatus), true],
  ['On order', (p) => p.onOrder],
  ['Price', (p) => rs(p.sellingPrice)],
  ['Active', (p) => badge(yesNo(p.isActive), p.isActive ? 'ok' : 'muted'), true],
])}
${pager(res, '/products', q)}
</section>
</div>`);
  bindFilters('/products');
}

async function productDetailPage([id]) {
  const { product: p } = await api(`/products/${id}`);
  const moves = can('inventory:read')
    ? await api(`/inventory/movements?${new URLSearchParams({ product: id, pageSize: 10 })}`)
    : null;
  show(`<h1>${esc(p.name)}</h1>
<div class="actions">${can('products:write') ? link(`/products/${id}/edit`, 'Edit') : ''} ${can('inventory:adjust') ? link(`/adjust?product=${id}`, 'Adjust stock') : ''} ${can('forecast:read') ? link(`/forecast/${id}`, 'Forecast') : ''} ${can('inventory:read') ? link(`/movements?product=${id}`, 'All movements') : ''}</div>
<div class="bento">
  <div class="stat hero"><span class="label">In stock</span><strong>${esc(p.stock)} ${esc(p.unit)}</strong><small>${stockBadge(p.stockStatus)} &nbsp; On order: ${esc(p.onOrder)}</small></div>
  <div class="stat wide"><span class="label">Selling price</span><strong>${rs(p.sellingPrice)}</strong><small>${p.taxInclusive ? 'incl GST' : '+ GST'}${p.mrp != null ? ' · MRP ' + rs(p.mrp) : ''}</small></div>
  <div class="stat"><span class="label">Cost price</span><strong>${rs(p.costPrice)}</strong></div>
  <div class="stat"><span class="label">GST</span><strong>${esc(p.gstRate)}%</strong></div>
  <section class="tile wide"><h2>Details</h2>${fields([
    ['SKU', p.sku],
    ['Barcode', p.barcode],
    ['Category', p.category?.name],
    ['Brand', p.brand],
    ['Description', p.description],
    ['Unit', p.unit],
    ['HSN', p.hsnCode],
    ['Pack size', p.packSize],
    ['Image URL', p.imageUrl],
    ['Active', yesNo(p.isActive)],
    ['Updated', dt(p.updatedAt)],
  ])}</section>
  <section class="tile wide"><h2>Restocking</h2>${fields([
    ['Reorder level', p.reorderLevel],
    ['Reorder quantity', p.reorderQuantity],
    ['Preferred supplier', p.preferredSupplier?.name],
    ['On order', p.onOrder],
  ])}</section>
${moves ? `<section class="tile full"><h2>Recent stock movements</h2>${movementsTable(moves.data)}</section>` : ''}
</div>`);
}

async function productFormPage([id]) {
  const [product, cats, sups] = await Promise.all([
    id ? api(`/products/${id}`).then((r) => r.product) : null,
    api('/categories'),
    can('purchases:read') ? api('/suppliers') : { data: [] },
  ]);
  const p = product ?? {
    unit: 'pcs',
    gstRate: 18,
    taxInclusive: true,
    reorderLevel: 0,
    reorderQuantity: 0,
    packSize: 1,
    isActive: true,
  };
  const input = (name, label, value, attrs = '') =>
    `<p>${esc(label)} <input name="${name}" value="${esc(value)}" ${attrs}></p>`;
  show(`<h1>${product ? 'Edit ' + esc(product.name) : 'New product'}</h1>
<form id="prod" class="form wide cols">
${input('sku', 'SKU', p.sku, 'required')}
${input('barcode', 'Barcode', p.barcode)}
${input('name', 'Name', p.name, 'required')}
<p class="full">Description <textarea name="description">${esc(p.description)}</textarea></p>
<p>Category <select name="category" required>${options(
    cats.data.map((c) => [c.id, c.name]),
    p.category?.id,
    '-- choose --',
  )}</select></p>
${input('brand', 'Brand', p.brand)}
<p>Unit <select name="unit">${options(UNITS, p.unit)}</select></p>
${input('hsnCode', 'HSN code', p.hsnCode, 'required')}
<p>GST % <select name="gstRate">${options(GST_RATES, p.gstRate)}</select></p>
${input('costPrice', 'Cost price ₹ (excl GST)', rupeesValue(p.costPrice), 'type="number" step="0.01" min="0" required')}
${input('sellingPrice', 'Selling price ₹', rupeesValue(p.sellingPrice), 'type="number" step="0.01" min="0" required')}
${input('mrp', 'MRP ₹', rupeesValue(p.mrp), 'type="number" step="0.01" min="0"')}
<p><label><input type="checkbox" name="taxInclusive" ${p.taxInclusive ? 'checked' : ''}> Selling price includes GST</label></p>
${input('reorderLevel', 'Reorder level', p.reorderLevel, 'type="number" step="any" min="0"')}
${input('reorderQuantity', 'Reorder quantity', p.reorderQuantity, 'type="number" step="any" min="0"')}
${input('packSize', 'Pack size', p.packSize, 'type="number" min="1" step="1"')}
${
  sups.data.length
    ? `<p>Preferred supplier <select name="preferredSupplier">${options(
        sups.data.map((s) => [s.id, s.name]),
        p.preferredSupplier?.id,
        'none',
      )}</select></p>`
    : ''
}
${input('imageUrl', 'Image URL', p.imageUrl)}
${product ? `<p><label><input type="checkbox" name="isActive" ${p.isActive ? 'checked' : ''}> Active</label></p>` : input('openingStock', 'Opening stock', 0, 'type="number" step="any" min="0"')}
<div class="form-actions"><button>Save</button> ${link(product ? '/products/' + product.id : '/products', 'cancel')}</div>
</form>`);
  onSubmit('#prod', async (fd) => {
    const clear = product ? null : undefined; // PATCH: null clears an optional field
    const opt = (v) => (v === '' || v === undefined ? clear : v);
    const body = {
      sku: fd.sku,
      barcode: opt(fd.barcode),
      name: fd.name,
      description: opt(fd.description),
      category: fd.category,
      brand: opt(fd.brand),
      unit: fd.unit,
      hsnCode: fd.hsnCode,
      gstRate: Number(fd.gstRate),
      costPrice: toPaise(fd.costPrice),
      sellingPrice: toPaise(fd.sellingPrice),
      mrp: fd.mrp === '' ? clear : toPaise(fd.mrp),
      taxInclusive: fd.taxInclusive === 'on',
      reorderLevel: num(fd.reorderLevel) ?? 0,
      reorderQuantity: num(fd.reorderQuantity) ?? 0,
      packSize: num(fd.packSize) ?? 1,
      imageUrl: opt(fd.imageUrl),
      ...('preferredSupplier' in fd && { preferredSupplier: opt(fd.preferredSupplier) }),
      ...(product
        ? { isActive: fd.isActive === 'on' }
        : { openingStock: num(fd.openingStock) ?? 0 }),
    };
    if (product && body.costPrice === undefined) delete body.costPrice;
    const res = await api(product ? `/products/${product.id}` : '/products', {
      method: product ? 'PATCH' : 'POST',
      body,
    });
    goSay('/products/' + res.product.id, 'Saved');
  });
}

async function categoriesPage() {
  const res = await api('/categories');
  const write = can('products:write');
  show(`<h1>Categories</h1>
${
  write
    ? `<form id="cat" class="inline-form card">Name <input name="name" required> Description <input name="description"> <button>Add category</button></form>`
    : ''
}
${table(res.data, [
  ['Name', (c) => link(`/products?category=${c.id}&status=all`, c.name), true],
  ['Description', (c) => c.description],
  ['Products', (c) => c.productCount],
  ['Active', (c) => activeBadge(c.isActive), true],
  ...(write
    ? [
        [
          '',
          (c) =>
            `<button data-edit="${c.id}" class="secondary small">rename</button> <button data-toggle="${c.id}" class="secondary small">${c.isActive ? 'deactivate' : 'activate'}</button> <button data-del="${c.id}" class="danger small">delete</button>`,
          true,
        ],
      ]
    : []),
])}`);
  const byId = (id) => res.data.find((c) => c.id === id);
  onSubmit('#cat', async (fd) => {
    await api('/categories', { method: 'POST', body: fd });
    reload();
  });
  onClick('[data-edit]', async (el) => {
    const c = byId(el.dataset.edit);
    const name = prompt('Name', c.name);
    if (name === null) return;
    const description = prompt('Description', c.description ?? '');
    await api(`/categories/${c.id}`, {
      method: 'PATCH',
      body: { name, description: description ?? undefined },
    });
    reload();
  });
  onClick('[data-toggle]', async (el) => {
    const c = byId(el.dataset.toggle);
    await api(`/categories/${c.id}`, { method: 'PATCH', body: { isActive: !c.isActive } });
    reload();
  });
  onClick('[data-del]', async (el) => {
    const name = el.closest('tr')?.cells[0]?.textContent.trim();
    const sure = await ask({
      title: 'Delete this category?',
      body: `${name ? `"${name}" will be removed. ` : ''}This can't be undone.`,
      confirm: 'Delete category',
      cancel: 'Keep it',
      danger: true,
    });
    if (!sure) return;
    await api(`/categories/${el.dataset.del}`, { method: 'DELETE' });
    reload();
  });
}

// --- Inventory -------------------------------------------------------------

function movementsTable(rows) {
  return table(rows, [
    ['When', (m) => dt(m.occurredAt)],
    [
      'Product',
      (m) => link('/products/' + m.product.id, `${m.product.sku} ${m.product.name}`),
      true,
    ],
    ['Type', (m) => MOVEMENT_TYPE_LABELS[m.type] ?? m.type],
    ['Qty', (m) => (m.quantity > 0 ? '+' : '') + m.quantity],
    ['Balance', (m) => m.balanceAfter],
    [
      'Reference',
      (m) => {
        if (!m.reference) return '';
        const base = { Sale: '/sales/', SaleReturn: '/returns/', PurchaseOrder: '/purchases/' }[
          m.reference.kind
        ];
        return base ? link(base + m.reference.id, m.reference.number) : esc(m.reference.number);
      },
      true,
    ],
    [
      'Reason',
      (m) => [m.reason && ADJUSTMENT_REASON_LABELS[m.reason], m.note].filter(Boolean).join(': '),
    ],
    ['By', (m) => m.createdBy?.name],
    ['Value', (m) => rs(m.value)],
  ]);
}

async function inventoryPage() {
  const [summary, out, low] = await Promise.all([
    can('reports:read') ? api('/inventory/summary') : null,
    api('/products?stock=out&pageSize=50'),
    api('/products?stock=low&sort=stock&pageSize=50'),
  ]);
  const prodTable = (rows) =>
    table(rows, [
      ['SKU', (p) => p.sku],
      ['Product', (p) => link('/products/' + p.id, p.name), true],
      ['Stock', (p) => `${p.stock} ${p.unit}`],
      ['Reorder level', (p) => p.reorderLevel],
      ['On order', (p) => p.onOrder],
      ...(can('inventory:adjust')
        ? [['', (p) => link('/adjust?product=' + p.id, 'adjust'), true]]
        : []),
    ]);
  show(`<h1>Inventory</h1>
<div class="actions">${link('/movements', 'Stock movements')} ${can('inventory:adjust') ? link('/adjust', 'Adjust stock') : ''}</div>
<div class="bento">
${
  summary
    ? `
  <div class="stat hero"><span class="label">At selling price</span><strong>${rs(summary.retailValue)}</strong><small>At cost ${rs(summary.costValue)}</small></div>
  <div class="stat"><span class="label">Products</span><strong>${summary.products}</strong></div>
  <div class="stat warn"><span class="label">Low stock</span><strong>${summary.lowStock}</strong></div>
  <div class="stat bad"><span class="label">Out of stock</span><strong>${summary.outOfStock}</strong></div>
  <div class="stat"><span class="label">Write-offs (30 days)</span><strong>${rs(summary.writeOffs30d.value)}</strong></div>
<section class="tile full"><h2>Stock value by category</h2>
${table(summary.byCategory, [
  ['Category', (r) => r.category.name],
  ['Products', (r) => r.products],
  ['Cost value', (r) => rs(r.costValue)],
  ['Retail value', (r) => rs(r.retailValue)],
  ['Low', (r) => r.lowStock],
  ['Out', (r) => r.outOfStock],
])}</section>`
    : ''
}
<section class="tile wide"><h2>Out of stock (${out.total})</h2>
${prodTable(out.data)}</section>
<section class="tile wide"><h2>Low stock (${low.total})</h2>
${prodTable(low.data)}</section>
</div>`);
}

async function movementsPage(_m, q) {
  const res = await api(`/inventory/movements?${q}`);
  show(`<h1>Stock movements</h1>
${filterForm(
  '/movements',
  q,
  `${q.get('product') ? `<input type="hidden" name="product" value="${esc(q.get('product'))}"> (one product) ` : ''}
Type <select name="type">${options(Object.entries(MOVEMENT_TYPE_LABELS), q.get('type'), 'any')}</select>
From <input type="date" name="from" value="${esc(q.get('from'))}"> To <input type="date" name="to" value="${esc(q.get('to'))}">`,
)}
${movementsTable(res.data)}
${pager(res, '/movements', q)}`);
  bindFilters('/movements');
}

async function adjustPage(_m, q) {
  const lines = [];
  if (q.get('product'))
    lines.push({
      product: (await api(`/products/${q.get('product')}`)).product,
      mode: 'set',
      quantity: '',
    });
  show(`<h1>Adjust stock</h1>
${pickerHtml('adj-add')}
<form id="adj" class="form wide">
<div id="adj-lines"></div>
<p>Reason <select name="reason">${options(Object.entries(ADJUSTMENT_REASON_LABELS))}</select></p>
<p>Note <input name="note" size="40"></p>
<p>"Set" = the counted quantity on the shelf. "Change" = add (+) or remove (-) that much.</p>
<button>Save adjustment</button>
</form>
<div id="adj-result"></div>`);
  const render = () => {
    $('#adj-lines').innerHTML = table(
      lines,
      [
        ['Product', (l) => `${l.product.sku} ${l.product.name}`],
        ['Current stock', (l) => `${l.product.stock} ${l.product.unit}`],
        [
          'Mode',
          (l, i) =>
            `<select data-mode="${i}">${options(
              [
                ['set', 'set to'],
                ['change', 'change by'],
              ],
              l.mode,
            )}</select>`,
          true,
        ],
        [
          'Quantity',
          (l, i) => `<input data-q="${i}" type="number" step="any" value="${esc(l.quantity)}">`,
          true,
        ],
        [
          '',
          (_l, i) => `<button type="button" data-rm="${i}" class="danger small">remove</button>`,
          true,
        ],
      ],
      'Add products above.',
    );
    $$('[data-mode]').forEach((el) =>
      el.addEventListener('change', () => (lines[el.dataset.mode].mode = el.value)),
    );
    $$('[data-q]').forEach((el) =>
      el.addEventListener('input', () => (lines[el.dataset.q].quantity = el.value)),
    );
    $$('[data-rm]').forEach((el) =>
      el.addEventListener('click', () => {
        lines.splice(Number(el.dataset.rm), 1);
        render();
      }),
    );
  };
  render();
  bindPicker('adj-add', (product) => {
    if (lines.some((l) => l.product.id === product.id)) throw new Error('Already in the list');
    lines.push({ product, mode: 'set', quantity: '' });
    render();
  });
  onSubmit('#adj', async (fd) => {
    const res = await api('/inventory/adjustments', {
      method: 'POST',
      body: {
        reason: fd.reason,
        note: fd.note,
        items: lines.map((l) => ({
          product: l.product.id,
          mode: l.mode,
          quantity: Number(l.quantity),
        })),
      },
    });
    lines.length = 0;
    render();
    say('Adjustment saved');
    $('#adj-result').innerHTML =
      '<h2>Result</h2>' +
      table(res.adjusted, [
        ['Product', (a) => a.product.name],
        ['Before', (a) => a.before],
        ['After', (a) => a.after],
        ['Change', (a) => a.change],
      ]) +
      (res.unchanged.length
        ? `<p>Unchanged: ${esc(res.unchanged.map((u) => u.name).join(', '))}</p>`
        : '');
  });
}

// --- Suppliers and purchase orders ------------------------------------------

async function suppliersPage(_m, q) {
  const res = await api(
    `/suppliers?${new URLSearchParams(q.get('search') ? { search: q.get('search') } : {})}`,
  );
  await getSettings();
  const manage = can('purchases:manage');
  const editing = q.get('edit') ? res.data.find((s) => s.id === q.get('edit')) : null;
  const s = editing ?? {
    stateCode: settings?.stateCode,
    leadTimeDays: 3,
    isActive: true,
    address: {},
  };
  const a = s.address ?? {};
  show(`<h1>Suppliers</h1>
${filterForm('/suppliers', q, `Search <input name="search" value="${esc(q.get('search'))}">`)}
${table(res.data, [
  ['Name', (x) => x.name],
  ['Contact', (x) => [x.contactPerson, x.phone, x.email].filter(Boolean).join(', ')],
  ['GSTIN', (x) => x.gstin],
  ['State', (x) => x.stateCode],
  ['Lead time (days)', (x) => x.leadTimeDays],
  ['Products', (x) => link(`/products?supplier=${x.id}&status=all`, String(x.productCount)), true],
  ['Active', (x) => activeBadge(x.isActive), true],
  ...(manage
    ? [
        [
          '',
          (x) =>
            `${link('/suppliers?edit=' + x.id, 'edit')} <button data-del="${x.id}" class="danger small">delete</button>`,
          true,
        ],
      ]
    : []),
])}
${
  manage
    ? `<h2>${editing ? 'Edit ' + esc(editing.name) : 'New supplier'}</h2>
<form id="sup" class="form">
<p>Name <input name="name" required value="${esc(s.name)}"></p>
<p>Contact person <input name="contactPerson" value="${esc(s.contactPerson)}"></p>
<p>Phone <input name="phone" value="${esc(s.phone)}"></p>
<p>Email <input name="email" value="${esc(s.email)}"></p>
<p>GSTIN <input name="gstin" value="${esc(s.gstin)}"></p>
<p>State <select name="stateCode">${stateOptions(s.stateCode)}</select></p>
<p>Address <input name="line1" placeholder="line 1" value="${esc(a.line1)}"> <input name="line2" placeholder="line 2" value="${esc(a.line2)}"> <input name="city" placeholder="city" value="${esc(a.city)}"> <input name="pincode" placeholder="PIN" value="${esc(a.pincode)}"></p>
<p>Lead time (days) <input name="leadTimeDays" type="number" min="0" max="90" value="${esc(s.leadTimeDays)}"></p>
<p><label><input type="checkbox" name="isActive" ${s.isActive ? 'checked' : ''}> Active</label></p>
<button>Save</button> ${editing ? link('/suppliers', 'cancel') : ''}
</form>`
    : ''
}`);
  bindFilters('/suppliers');
  onSubmit('#sup', async (fd) => {
    const body = {
      name: fd.name,
      contactPerson: fd.contactPerson,
      phone: fd.phone,
      email: fd.email,
      gstin: fd.gstin,
      stateCode: fd.stateCode,
      address: { line1: fd.line1, line2: fd.line2, city: fd.city, pincode: fd.pincode },
      leadTimeDays: Number(fd.leadTimeDays),
      isActive: fd.isActive === 'on',
    };
    await api(editing ? `/suppliers/${editing.id}` : '/suppliers', {
      method: editing ? 'PUT' : 'POST',
      body,
    });
    goSay('/suppliers', 'Saved');
  });
  onClick('[data-del]', async (el) => {
    const name = el.closest('tr')?.cells[0]?.textContent.trim();
    const sure = await ask({
      title: 'Delete this supplier?',
      body: `${name ? `"${name}" will be removed. ` : ''}This can't be undone.`,
      confirm: 'Delete supplier',
      cancel: 'Keep it',
      danger: true,
    });
    if (!sure) return;
    await api(`/suppliers/${el.dataset.del}`, { method: 'DELETE' });
    reload();
  });
}

async function purchasesPage(_m, q) {
  const [res, sups] = await Promise.all([api(`/purchase-orders?${q}`), api('/suppliers')]);
  show(`<h1>Purchase orders</h1>
${can('purchases:manage') ? `<p><a class="btn" href="#/purchases/new">${icon('plus', 16)}New purchase order</a></p>` : ''}
${filterForm(
  '/purchases',
  q,
  `Status <select name="status">${options(['open', ...PURCHASE_ORDER_STATUSES], q.get('status'), 'any')}</select>
Supplier <select name="supplier">${options(
    sups.data.map((s) => [s.id, s.name]),
    q.get('supplier'),
    'any',
  )}</select>
PO number <input name="search" value="${esc(q.get('search'))}">`,
)}
${table(res.data, [
  ['PO', (o) => link('/purchases/' + o.id, o.poNumber), true],
  ['Supplier', (o) => o.supplier.name],
  ['Status', (o) => poBadge(o), true],
  ['Items', (o) => o.itemCount],
  ['Total', (o) => rs(o.total)],
  ['Ordered', (o) => day(o.orderedAt)],
  ['Expected', (o) => day(o.expectedAt)],
  ['Created', (o) => day(o.createdAt)],
])}
${pager(res, '/purchases', q)}`);
  bindFilters('/purchases');
}

async function purchaseFormPage([id]) {
  const [order, sups] = await Promise.all([
    id ? api(`/purchase-orders/${id}`).then((r) => r.purchaseOrder) : null,
    api('/suppliers'),
  ]);
  if (order && order.status !== 'draft') throw new Error('Only drafts can be edited');
  const lines = order
    ? order.items.map((i) => ({
        product: { ...i.product },
        quantity: i.quantity,
        unitCost: i.unitCost,
      }))
    : [];
  show(`<h1>${order ? 'Edit ' + esc(order.poNumber) : 'New purchase order'}</h1>
${pickerHtml('po-add')}
<form id="po" class="form wide">
<div id="po-lines"></div>
<p>Supplier <select name="supplier" required>${options(
    sups.data
      .filter((s) => s.isActive || s.id === order?.supplier.id)
      .map((s) => [s.id, `${s.name} (${s.leadTimeDays} days)`]),
    order?.supplier.id,
    '-- choose --',
  )}</select></p>
<p>Expected delivery <input type="date" name="expectedAt" value="${esc(order?.expectedAt?.slice(0, 10))}"> (blank = supplier lead time)</p>
<p>Notes <input name="notes" size="40" value="${esc(order?.notes)}"></p>
<button name="act" value="draft" class="secondary">Save draft</button> <button name="act" value="place">Place order</button>
</form>`);
  const render = () => {
    $('#po-lines').innerHTML = table(
      lines,
      [
        ['Product', (l) => `${l.product.sku} ${l.product.name}`],
        [
          'Qty',
          (l, i) =>
            `<input data-q="${i}" type="number" step="any" min="0" value="${esc(l.quantity)}"> ${esc(l.product.unit)}`,
          true,
        ],
        [
          'Unit cost ₹ (excl GST)',
          (l, i) =>
            `<input data-c="${i}" type="number" step="0.01" min="0" value="${rupeesValue(l.unitCost)}">`,
          true,
        ],
        [
          '',
          (_l, i) => `<button type="button" data-rm="${i}" class="danger small">remove</button>`,
          true,
        ],
      ],
      'Add products above.',
    );
    $$('[data-q]').forEach((el) =>
      el.addEventListener('input', () => (lines[el.dataset.q].quantity = el.value)),
    );
    $$('[data-c]').forEach((el) =>
      el.addEventListener('input', () => (lines[el.dataset.c].unitCost = toPaise(el.value))),
    );
    $$('[data-rm]').forEach((el) =>
      el.addEventListener('click', () => {
        lines.splice(Number(el.dataset.rm), 1);
        render();
      }),
    );
  };
  render();
  bindPicker('po-add', (product) => {
    if (lines.some((l) => l.product.id === product.id)) throw new Error('Already in the order');
    lines.push({
      product,
      quantity: product.reorderQuantity || 1,
      unitCost: product.costPrice ?? 0,
    });
    const sel = $('#po [name=supplier]');
    if (!sel.value && product.preferredSupplier) sel.value = product.preferredSupplier.id;
    render();
  });
  onSubmit('#po', async (fd, _form, submitter) => {
    const body = {
      supplier: fd.supplier,
      items: lines.map((l) => ({
        product: l.product.id,
        quantity: Number(l.quantity),
        unitCost: l.unitCost ?? 0,
      })),
      ...(fd.expectedAt && { expectedAt: fd.expectedAt }),
      notes: fd.notes,
    };
    const place = submitter?.value === 'place';
    let res;
    if (order) {
      res = await api(`/purchase-orders/${order.id}`, { method: 'PUT', body });
      if (place) res = await api(`/purchase-orders/${order.id}/place`, { method: 'POST' });
    } else {
      res = await api('/purchase-orders', { method: 'POST', body: { ...body, place } });
    }
    goSay('/purchases/' + res.purchaseOrder.id, place ? 'Order placed' : 'Draft saved');
  });
}

async function purchaseDetailPage([id]) {
  const { purchaseOrder: o } = await api(`/purchase-orders/${id}`);
  const manage = can('purchases:manage');
  const open = o.status === 'ordered' || o.status === 'partially_received';
  const remaining = o.items.filter((i) => i.remainingQuantity > 0);
  show(`<h1>Purchase order ${esc(o.poNumber)}</h1>
<p>${poBadge(o)}</p>
<div class="bento">
  <div class="stat hero"><span class="label">Order total</span><strong>${rs(o.total)}</strong><small>Taxable ${rs(o.taxable)}</small></div>
  <div class="stat"><span class="label">Items</span><strong>${o.items.length}</strong></div>
  <div class="stat"><span class="label">Expected</span><strong>${esc(day(o.expectedAt) || '-')}</strong></div>
  <div class="stat wide"><span class="label">Supplier</span><strong>${esc(o.supplierDetails.name)}</strong><small>${esc(o.supplierDetails.phone ?? '')}</small></div>
<section class="tile wide"><h2>Order</h2>${fields([
    [
      'Supplier',
      `${o.supplierDetails.name} ${o.supplierDetails.gstin ?? ''} ${o.supplierDetails.phone ?? ''}`,
    ],
    ['Inter-state', yesNo(o.interState)],
    ['Ordered', dt(o.orderedAt)],
    ['Expected', day(o.expectedAt)],
    ['Received', dt(o.receivedAt)],
    ['Cancelled', o.cancelledAt ? `${dt(o.cancelledAt)}: ${o.cancelReason ?? ''}` : ''],
    ['Taxable', rs(o.taxable)],
    ['GST', rs(gst(o))],
    ['Total', rs(o.total)],
    ['Notes', o.notes],
    ['Created by', o.createdBy?.name],
  ])}</section>
<section class="tile wide"><h2>Deliveries</h2>
${table(o.receipts, [
  ['When', (r) => dt(r.receivedAt)],
  ['By', (r) => r.receivedBy?.name],
  ['Supplier invoice', (r) => r.supplierInvoiceNumber],
  ['Items', (r) => r.items.map((i) => `${i.product.name} x ${i.quantity}`).join(', ')],
  ['Note', (r) => r.note],
])}</section>
<section class="tile full"><h2>Items</h2>
${table(o.items, [
  ['Product', (i) => link('/products/' + i.product.id, `${i.product.sku} ${i.product.name}`), true],
  ['Ordered', (i) => `${i.quantity} ${i.product.unit}`],
  ['Received', (i) => i.receivedQuantity],
  ['Remaining', (i) => i.remainingQuantity],
  ['Unit cost', (i) => rs(i.unitCost)],
  ['GST %', (i) => i.gstRate],
  ['Total', (i) => rs(i.total)],
])}</section>
</div>
${
  manage && o.status === 'draft'
    ? `<div class="actions">${link(`/purchases/${o.id}/edit`, 'Edit draft')} <button id="place">Place order</button></div>`
    : ''
}
${
  manage && open && remaining.length
    ? `<h2>Receive goods</h2>
<form id="recv" class="form wide">
${table(remaining, [
  ['Product', (i) => `${i.product.sku} ${i.product.name}`],
  ['Remaining', (i) => i.remainingQuantity],
  [
    'Received now',
    (i) =>
      `<input name="q_${esc(i.product.id)}" type="number" step="any" min="0" max="${i.remainingQuantity}" value="${i.remainingQuantity}">`,
    true,
  ],
])}
<p>Supplier invoice no. <input name="supplierInvoiceNumber"> Note <input name="note"></p>
<button>Record delivery</button>
</form>`
    : ''
}
${
  manage && (o.status === 'draft' || open)
    ? `<h2>${o.status === 'partially_received' ? 'Close order (rest will not come)' : 'Cancel order'}</h2>
<form id="cancel" class="inline-form">Reason <input name="reason" required> <button class="danger">${o.status === 'partially_received' ? 'Close' : 'Cancel order'}</button></form>`
    : ''
}`);
  onClick('#place', async () => {
    await api(`/purchase-orders/${o.id}/place`, { method: 'POST' });
    reload();
  });
  onSubmit('#recv', async (fd) => {
    const items = remaining
      .map((i) => ({ product: i.product.id, quantity: Number(fd['q_' + i.product.id] || 0) }))
      .filter((i) => i.quantity > 0);
    await api(`/purchase-orders/${o.id}/receive`, {
      method: 'POST',
      body: { items, supplierInvoiceNumber: fd.supplierInvoiceNumber, note: fd.note },
    });
    await reload();
    say('Delivery recorded');
  });
  onSubmit('#cancel', async (fd) => {
    const closing = o.status === 'partially_received';
    const sure = await ask({
      title: closing ? `Close order ${o.poNumber}?` : `Cancel order ${o.poNumber}?`,
      body: "This can't be undone.",
      confirm: closing ? 'Close order' : 'Cancel order',
      cancel: 'Keep order',
      danger: true,
    });
    if (!sure) return;
    await api(`/purchase-orders/${o.id}/cancel`, { method: 'POST', body: { reason: fd.reason } });
    reload();
  });
}

// --- Customers -------------------------------------------------------------

function customerForm(c = { isActive: true }) {
  const a = c.address ?? {};
  return `<form id="cust-form" class="form">
<p>Name <input name="name" required value="${esc(c.name)}"></p>
<p>Phone <input name="phone" value="${esc(c.phone)}"></p>
<p>Email <input name="email" value="${esc(c.email)}"></p>
<p>GSTIN <input name="gstin" value="${esc(c.gstin)}"></p>
<p>State <select name="stateCode">${stateOptions(c.stateCode, 'local (shop state)')}</select></p>
<p>Address <input name="line1" placeholder="line 1" value="${esc(a.line1)}"> <input name="line2" placeholder="line 2" value="${esc(a.line2)}"> <input name="city" placeholder="city" value="${esc(a.city)}"> <input name="pincode" placeholder="PIN" value="${esc(a.pincode)}"></p>
<p><label><input type="checkbox" name="isActive" ${c.isActive ? 'checked' : ''}> Active</label></p>
<button>Save</button>
</form>`;
}
const customerBody = (fd) => ({
  name: fd.name,
  phone: fd.phone,
  email: fd.email,
  gstin: fd.gstin,
  stateCode: fd.stateCode,
  address: { line1: fd.line1, line2: fd.line2, city: fd.city, pincode: fd.pincode },
  isActive: fd.isActive === 'on',
});

async function customersPage(_m, q) {
  const params = new URLSearchParams(q);
  params.delete('new');
  const res = await api(`/customers?${params}`);
  show(`<h1>Customers</h1>
${filterForm(
  '/customers',
  q,
  `Search <input name="search" value="${esc(q.get('search'))}"> Status <select name="status">${options(['active', 'inactive', 'all'], q.get('status'))}</select>`,
)}
${table(res.data, [
  ['Name', (c) => link('/customers/' + c.id, c.name), true],
  ['Phone', (c) => c.phone],
  ['GSTIN', (c) => c.gstin],
  ['State', (c) => c.stateCode],
  ['Bills', (c) => c.stats.visits],
  ['Spent', (c) => rs(c.stats.totalSpent)],
  ['Last purchase', (c) => day(c.stats.lastPurchaseAt)],
  ['Active', (c) => activeBadge(c.isActive), true],
])}
${pager(res, '/customers', params)}
${can('customers:write') ? `<h2>New customer</h2>${customerForm()}` : ''}`);
  bindFilters('/customers');
  onSubmit('#cust-form', async (fd) => {
    const r = await api('/customers', { method: 'POST', body: customerBody(fd) });
    goSay('/customers/' + r.customer.id, 'Customer added');
  });
}

async function customerDetailPage([id]) {
  const [{ customer: c }, sales, returns] = await Promise.all([
    api(`/customers/${id}`),
    api(`/sales?${new URLSearchParams({ customer: id, pageSize: 10 })}`),
    api(`/returns?${new URLSearchParams({ customer: id, pageSize: 5 })}`),
  ]);
  show(`<h1>${esc(c.name)}</h1>
<div class="bento">
  <div class="stat hero"><span class="label">Total spent (net)</span><strong>${rs(c.stats.totalSpent)}</strong><small>Last purchase: ${esc(day(c.stats.lastPurchaseAt) || '-')}</small></div>
  <div class="stat"><span class="label">Bills</span><strong>${c.stats.visits}</strong></div>
  <div class="stat"><span class="label">Average bill</span><strong>${rs(c.stats.averageBill)}</strong></div>
  <div class="stat wide"><span class="label">Returns</span><strong>${c.stats.returns}</strong><small>Refunded ${rs(c.stats.refunded)}</small></div>
<section class="tile wide"><h2>Profile</h2>${fields([
    ['Phone', c.phone],
    ['Email', c.email],
    ['GSTIN', c.gstin],
    ['State', c.stateCode],
    [
      'Address',
      [c.address?.line1, c.address?.line2, c.address?.city, c.address?.pincode]
        .filter(Boolean)
        .join(', '),
    ],
    ['Active', yesNo(c.isActive)],
    ['Bills', c.stats.visits],
    ['Total spent (net)', rs(c.stats.totalSpent)],
    ['Average bill', rs(c.stats.averageBill)],
    ['First purchase', day(c.stats.firstPurchaseAt)],
    ['Last purchase', day(c.stats.lastPurchaseAt)],
    ['Returns', c.stats.returns],
    ['Refunded', rs(c.stats.refunded)],
  ])}</section>
<section class="tile wide"><h2>Top products</h2>
${table(c.topProducts, [
  ['Product', (t) => t.product.name],
  ['Qty', (t) => `${t.quantity} ${t.product.unit}`],
  ['Total', (t) => rs(t.total)],
])}</section>
<section class="tile wide"><h2>Recent bills</h2>
${table(sales.data, [
  ['Invoice', (s) => link('/sales/' + s.id, s.invoiceNumber), true],
  ['Date', (s) => dt(s.soldAt)],
  ['Total', (s) => rs(s.grandTotal)],
  ['Status', (s) => saleBadge(s.status), true],
])}
${sales.total > sales.data.length ? `<p>${link('/sales?customer=' + id, 'all bills')}</p>` : ''}</section>
<section class="tile wide"><h2>Recent returns</h2>
${table(returns.data, [
  ['Credit note', (r) => link('/returns/' + r.id, r.returnNumber), true],
  ['Date', (r) => dt(r.returnedAt)],
  ['Refund', (r) => rs(r.totalRefund)],
])}</section>
</div>
${can('customers:write') ? `<h2>Edit</h2>${customerForm(c)}<p><button id="del" class="danger">Delete customer</button> <span class="sub">(only if never billed)</span></p>` : ''}`);
  onSubmit('#cust-form', async (fd) => {
    await api(`/customers/${id}`, { method: 'PUT', body: customerBody(fd) });
    await reload();
    say('Saved');
  });
  onClick('#del', async () => {
    const sure = await ask({
      title: 'Delete this customer?',
      body: `${c.name} will be removed. Only customers who have never been billed can be deleted.`,
      confirm: 'Delete customer',
      cancel: 'Keep customer',
      danger: true,
    });
    if (!sure) return;
    await api(`/customers/${id}`, { method: 'DELETE' });
    go('/customers');
  });
}

// --- Reports ---------------------------------------------------------------

const TAX_SPLIT = new Set(['cgst', 'sgst', 'igst']);

function cell(value, type) {
  if (value === null || value === undefined) return '';
  if (type === 'money') return rs(value);
  if (type === 'percent') return `${Number(value).toFixed(1)}%`;
  return value;
}

async function reportPage([kind], q) {
  kind ??= 'sales';
  const cats = kind === 'products' || kind === 'stock' ? await api('/categories') : null;
  const res = await api(`/reports/${kind}?${q}`);
  const r = res.report;
  const extra = {
    sales: `Group by <select name="groupBy">${options(['day', 'week', 'month'], q.get('groupBy'))}</select>`,
    products: `Sort <select name="sort">${options(['sales', 'profit', 'quantity'], q.get('sort'))}</select>`,
    stock: `Show <select name="stock">${options(['all', 'low', 'out', 'dead'], q.get('stock'))}</select>`,
    gst: '',
  }[kind];
  const catSelect = cats
    ? ` Category <select name="category">${options(
        cats.data.map((c) => [c.id, c.name]),
        q.get('category'),
        'all',
      )}</select>`
    : '';
  const dates =
    kind === 'stock'
      ? ''
      : `From <input type="date" name="from" value="${esc(q.get('from'))}"> To <input type="date" name="to" value="${esc(q.get('to'))}"> `;
  show(`<h1>${esc(r.title)}</h1>
<div class="tabs">${['sales', 'products', 'gst', 'stock'].map((k) => `<a class="tab${k === kind ? ' active' : ''}" href="#/reports/${k}">${k}</a>`).join('')}</div>
<p class="sub">${esc(r.subtitle)}</p>
${filterForm('/reports/' + kind, q, dates + extra + catSelect)}
<p><button id="pdf">Download PDF</button></p>
<div class="bento">${(r.highlights ?? [])
    .map(
      (h) =>
        `<div class="stat"><span class="label">${esc(h.label)}</span><strong>${esc(cell(h.value, h.type))}</strong></div>`,
    )
    .join('')}
${r.sections
  .map(
    (
      s,
    ) => `<section class="tile full"><div class="section-head"><h2>${esc(s.title)}</h2><button data-csv="${esc(s.id)}" class="secondary small">Download CSV</button></div>
${s.description ? `<p class="sub">${esc(s.description)}</p>` : ''}
${table(
  s.totals ? [...s.rows, s.totals] : s.rows,
  s.columns
    .filter((c) => !TAX_SPLIT.has(c.key))
    .map((c) => [c.key === 'tax' ? 'GST' : c.label, (row) => cell(row[c.key], c.type)]),
  s.empty ?? 'No rows.',
)}</section>`,
  )
  .join('\n')}
</div>`);
  bindFilters('/reports/' + kind);
  onClick('#pdf', () =>
    download(`/reports/${kind}?${qp(q, { format: 'pdf' })}`, `${kind}-report.pdf`),
  );
  onClick('[data-csv]', (el) =>
    download(
      `/reports/${kind}?${qp(q, { format: 'csv', section: el.dataset.csv })}`,
      `${kind}-${el.dataset.csv}.csv`,
    ),
  );
}

// --- Smart restock ---------------------------------------------------------

async function restockPage(_m, q) {
  const [{ overview }, { accuracy }, sups] = await Promise.all([
    api('/forecast'),
    api('/forecast/accuracy'),
    can('purchases:manage') ? api('/suppliers') : { data: [] },
  ]);
  const status = q.get('status');
  const items = status ? overview.items.filter((i) => i.status === status) : overview.items;
  show(`<h1>Smart restock</h1>
<div class="actions">${link('/restock/plans', 'Restock plans')}</div>
<p class="sub">As of ${dt(overview.asOf)}</p>
<div class="chips">${Object.entries(overview.counts)
    .map(
      ([k, v]) =>
        `<a class="chip${status === k ? ' active' : ''}" href="#/restock?status=${esc(k)}">${esc(k)}: ${v}</a>`,
    )
    .join('')}<a class="chip${status ? '' : ' active'}" href="#/restock">all</a></div>
${accuracy ? `<p class="sub">Forecast accuracy (last ${accuracy.weeks} weeks, ${accuracy.products} products): WAPE ${(accuracy.wape * 100).toFixed(1)}% vs moving average ${(accuracy.baseline.wape * 100).toFixed(1)}%</p>` : ''}
<div class="bento">
${Object.entries(overview.counts)
  .map(
    ([k, v]) =>
      `<div class="stat${k === 'reorder' ? ' bad' : k === 'watch' ? ' warn' : ''}"><span class="label">${esc(k)}</span><strong>${v}</strong></div>`,
  )
  .join('')}
${
  can('purchases:manage')
    ? `<section class="tile full"><h2>Prepare a restock plan</h2>
<form id="plan" class="inline-form">Supplier <select name="supplier">${options(
        sups.data.map((s) => [s.id, s.name]),
        '',
        'all suppliers',
      )}</select> Budget ₹ (incl GST, optional) <input name="budget" type="number" step="0.01" min="1"> <button>Prepare draft plan</button></form></section>`
    : ''
}
<section class="tile full"><h2>Products${status ? ` (${esc(status)})` : ''}</h2>
${table(items, [
  ['Product', (i) => link('/forecast/' + i.product.id, `${i.product.sku} ${i.product.name}`), true],
  ['Status', (i) => restockBadge(i.status), true],
  ['Stock', (i) => `${i.stock} ${i.product.unit}`],
  ['On order', (i) => i.onOrder],
  ['Per day', (i) => i.dailyDemand.toFixed(2)],
  ['Days left', (i) => i.daysUntilStockout ?? '-'],
  ['Reorder point', (i) => i.reorderPoint.toFixed(1)],
  ['Suggest', (i) => i.suggestedQuantity],
  ['Supplier', (i) => i.supplier?.name],
  ['Why', (i) => i.reasons.join(' ')],
])}</section>
</div>`);
  onSubmit('#plan', async (fd) => {
    const res = await api('/restock/plans', {
      method: 'POST',
      body: {
        ...(fd.supplier && { supplier: fd.supplier }),
        ...(fd.budget && { budget: toPaise(fd.budget) }),
        source: 'manual',
      },
    });
    go('/restock/plans/' + res.plan.id);
  });
}

async function forecastPage([id]) {
  const { forecast: f } = await api(`/forecast/products/${id}`);
  const i = f.item;
  show(`<h1>Forecast: ${esc(i.product.name)}</h1>
<div class="actions">${link('/products/' + id, 'Product page')} ${link('/restock', 'Smart restock')}</div>
<div class="bento">
  <div class="stat hero"><span class="label">Days until stock-out</span><strong>${i.daysUntilStockout ?? '-'}</strong><small>${restockBadge(i.status)}</small></div>
  <div class="stat"><span class="label">In stock</span><strong>${esc(i.stock)} ${esc(i.product.unit)}</strong></div>
  <div class="stat"><span class="label">Sales per day</span><strong>${i.dailyDemand.toFixed(2)}</strong></div>
  <div class="stat"><span class="label">Suggested order</span><strong>${esc(i.suggestedQuantity)}</strong></div>
  <div class="stat"><span class="label">Reorder point</span><strong>${i.reorderPoint.toFixed(1)}</strong></div>
<section class="tile wide"><h2>Details</h2>${fields([
    ['Status', i.status],
    [
      'Method',
      `${f.model.method} (alpha ${f.model.alpha}, beta ${f.model.beta}, gamma ${f.model.gamma}, ${f.model.historyDays} days of history)`,
    ],
    ['Stock', `${i.stock} ${i.product.unit}`],
    ['On order', i.onOrder],
    ['Expected sales per day', i.dailyDemand.toFixed(2)],
    ['Days until stock-out', i.daysUntilStockout ?? '-'],
    ['Lead time demand', i.leadTimeDemand.toFixed(1)],
    ['Safety stock', i.safetyStock.toFixed(1)],
    ['Reorder point', i.reorderPoint.toFixed(1)],
    ['Suggested order', i.suggestedQuantity],
    ['Supplier', i.supplier ? `${i.supplier.name} (${i.supplier.leadTimeDays} days)` : ''],
    [
      'Festival',
      i.festival
        ? `${i.festival.name} in ${i.festival.inDays} days, x${i.festival.uplift.toFixed(2)}`
        : '',
    ],
    ['Why', i.reasons.join(' ')],
  ])}</section>
<section class="tile wide"><h2>Next 4 weeks</h2>
${table(f.forecast, [
  ['Date', (d) => d.date],
  ['Expected', (d) => d.expected.toFixed(1)],
  ['Low (80%)', (d) => d.low.toFixed(1)],
  ['High (80%)', (d) => d.high.toFixed(1)],
  ['Festival', (d) => d.festival],
])}</section>
<section class="tile full"><h2>Last 8 weeks of sales</h2>
${table(f.history, [
  ['Date', (d) => d.date],
  ['Sold', (d) => d.quantity],
  ['Ran out', (d) => (d.stockedOut ? 'yes' : '')],
])}</section>
</div>`);
}

async function plansPage(_m, q) {
  const res = await api(`/restock/plans?${q}`);
  show(`<h1>Restock plans</h1>
<div class="actions">${link('/restock', 'Smart restock')}</div>
${filterForm('/restock/plans', q, `Status <select name="status">${options(RESTOCK_PLAN_STATUSES, q.get('status'), 'any')}</select>`)}
${table(res.data, [
  ['Plan', (p) => link('/restock/plans/' + p.id, p.planNumber), true],
  ['Status', (p) => planBadge(p.status), true],
  ['Source', (p) => p.source],
  ['Items', (p) => p.itemCount],
  ['Suppliers', (p) => p.supplierCount],
  ['Total', (p) => rs(p.total)],
  ['Budget', (p) => rs(p.budget)],
  ['Created', (p) => dt(p.createdAt)],
  ['By', (p) => p.createdBy?.name],
])}
${pager(res, '/restock/plans', q)}`);
  bindFilters('/restock/plans');
}

async function planPage([id]) {
  const { plan: p } = await api(`/restock/plans/${id}`);
  const editable = p.status === 'draft' && can('purchases:manage');
  const all = p.groups.flatMap((g) => g.items);
  show(`<h1>Restock plan ${esc(p.planNumber)}</h1>
<p>${planBadge(p.status)}</p>
<div class="bento">
  <div class="stat hero"><span class="label">Total (incl GST)</span><strong>${rs(p.total)}</strong><small>Budget: ${p.budget ? rs(p.budget) : 'none'}</small></div>
  <div class="stat"><span class="label">Products</span><strong>${all.length}</strong></div>
  <div class="stat"><span class="label">Suppliers</span><strong>${p.groups.length}</strong></div>
</div>
${fields([
  ['Status', p.status],
  ['Source', p.source],
  ['Budget', rs(p.budget)],
  ['Total (incl GST)', rs(p.total)],
  ['Created', dt(p.createdAt)],
  ['Expires', p.status === 'draft' ? dt(p.expiresAt) : ''],
  ['Confirmed', p.confirmedAt ? `${dt(p.confirmedAt)} by ${p.confirmedBy?.name ?? ''}` : ''],
  ['Cancelled', dt(p.cancelledAt)],
  ['Expired because', p.expiredReason],
])}
${editable ? `${pickerHtml('plan-add')}` : ''}
<form id="plan-edit">
${p.groups
  .map(
    (
      g,
    ) => `<h2>${esc(g.supplier.name)} (${g.supplier.leadTimeDays} days)${g.purchaseOrder ? ' - ' + link('/purchases/' + g.purchaseOrder.id, g.purchaseOrder.poNumber) : ''}</h2>
${table(g.items, [
  ['Product', (i) => link('/forecast/' + i.product.id, `${i.product.sku} ${i.product.name}`), true],
  ['Stock', (i) => i.stock],
  ['On order', (i) => i.onOrder],
  ['Per day', (i) => i.dailyDemand.toFixed(2)],
  ['Days left', (i) => i.daysUntilStockout ?? '-'],
  ['Suggested', (i) => i.suggestedQuantity],
  [
    'Quantity',
    (i) =>
      editable
        ? `<input name="q_${esc(i.product.id)}" type="number" step="any" min="0" value="${i.quantity}"> (0 removes)`
        : esc(i.quantity),
    true,
  ],
  ['Unit cost', (i) => rs(i.unitCost)],
  ['Total', (i) => rs(i.total)],
])}
<p class="sub">Supplier total <b>${rs(g.total)}</b></p>`,
  )
  .join('')}
${editable ? '<button>Save quantities</button>' : ''}
</form>
${
  p.skipped.length
    ? `<h2>Skipped</h2>${table(p.skipped, [
        ['Product', (s) => s.product.name],
        ['Reason', (s) => s.reason],
      ])}`
    : ''
}
${editable ? '<div class="actions"><button id="confirm" class="charge">Confirm: place purchase orders</button> <button id="cancel" class="danger">Cancel plan</button></div>' : ''}`);
  const save = (items) => api(`/restock/plans/${id}`, { method: 'PATCH', body: { items } });
  onSubmit('#plan-edit', async (fd) => {
    await save(
      all
        .map((i) => ({ product: i.product.id, quantity: Number(fd['q_' + i.product.id] || 0) }))
        .filter((i) => i.quantity > 0),
    );
    await reload();
    say('Plan updated');
  });
  if (editable)
    bindPicker('plan-add', async (product) => {
      if (all.some((i) => i.product.id === product.id)) throw new Error('Already in the plan');
      const qty = Number(
        prompt(
          `Quantity of ${product.name}`,
          String(product.reorderQuantity || product.packSize || 1),
        ),
      );
      if (!(qty > 0)) return;
      await save([
        ...all.map((i) => ({ product: i.product.id, quantity: i.quantity })),
        { product: product.id, quantity: qty },
      ]);
      await reload();
    });
  onClick('#confirm', async () => {
    const sure = await ask({
      title: 'Place purchase orders?',
      body: 'One purchase order will be created for each supplier in this plan.',
      confirm: 'Place orders',
      cancel: 'Not yet',
    });
    if (!sure) return;
    await api(`/restock/plans/${id}/confirm`, { method: 'POST' });
    await reload();
    say('Purchase orders placed');
  });
  onClick('#cancel', async () => {
    const sure = await ask({
      title: 'Cancel this plan?',
      body: 'The plan will be cancelled and no purchase orders will be placed.',
      confirm: 'Cancel plan',
      cancel: 'Keep plan',
      danger: true,
    });
    if (!sure) return;
    await api(`/restock/plans/${id}/cancel`, { method: 'POST' });
    reload();
  });
}

// --- Assistant -------------------------------------------------------------

const chat = [];

async function assistantPage() {
  const status = await api('/assistant/status');
  if (!status.enabled) {
    show(
      '<h1>Assistant</h1><p>The assistant is off. Set GEMINI_API_KEY in the API environment to turn it on.</p>',
    );
    return;
  }
  const render = () => {
    $('#log').innerHTML = chat.length
      ? chat
          .map(
            (m) =>
              `<div class="bubble ${m.role === 'user' ? 'me' : 'bot'}"><b>${m.role === 'user' ? 'You' : 'Assistant'}</b><p>${esc(m.content).replace(/\n/g, '<br>')}</p>${m.plan ? `<p>Plan: ${link('/restock/plans/' + m.plan.id, m.plan.planNumber)} (review and confirm it there)</p>` : ''}${m.tools?.length ? `<small>tools: ${esc(m.tools.join(', '))}</small>` : ''}</div>`,
          )
          .join('')
      : '<p class="sub">Ask about sales, stock, GST or restocking.</p>';
  };
  show(`<h1>Assistant</h1>
<p class="sub">Model: ${esc(status.model)} <button id="reset" class="secondary small">New conversation</button></p>
<div id="log"></div>
<form id="ask" class="chat-form"><textarea name="q" rows="3" required placeholder="Ask something..."></textarea><button>Send</button></form>`);
  render();
  onClick('#reset', () => {
    chat.length = 0;
    render();
  });
  onSubmit('#ask', async (fd, form) => {
    chat.push({ role: 'user', content: fd.q });
    form.reset();
    render();
    say('Thinking...');
    try {
      const res = await api('/assistant/chat', {
        method: 'POST',
        body: { messages: chat.slice(-20).map(({ role, content }) => ({ role, content })) },
      });
      chat.push({ role: 'assistant', content: res.reply, tools: res.toolsUsed, plan: res.plan });
      say('');
    } catch (err) {
      chat.pop();
      throw err;
    } finally {
      render();
    }
  });
}

// --- Users and account -----------------------------------------------------

async function usersPage(_m, q) {
  const res = await api(`/users?${q}`);
  show(`<h1>Users</h1>
${filterForm(
  '/users',
  q,
  `Search <input name="search" value="${esc(q.get('search'))}"> Role <select name="role">${options(ROLES, q.get('role'), 'any')}</select> Status <select name="status">${options(['active', 'inactive'], q.get('status'), 'all')}</select>`,
)}
${table(res.data, [
  ['Name', (u) => u.name],
  ['Email', (u) => u.email],
  ['Role', (u) => `<select data-role="${u.id}">${options(ROLES, u.role)}</select>`, true],
  [
    'Active',
    (u) => `<input type="checkbox" data-active="${u.id}" ${u.isActive ? 'checked' : ''}>`,
    true,
  ],
  ['Last sign-in', (u) => dt(u.lastLoginAt)],
  [
    '',
    (u) =>
      `<button data-rename="${u.id}" class="secondary small">rename</button> <button data-reset="${u.id}" class="danger small">reset password</button>`,
    true,
  ],
])}
<h2>Add user</h2>
<form id="user" class="inline-form card">Name <input name="name" required> Email <input name="email" type="email" required> Role <select name="role">${options(ROLES, 'cashier')}</select> Password <input name="password" type="password" required> <button>Add</button></form>`);
  bindFilters('/users');
  const patch = async (id, body) => {
    await api(`/users/${id}`, { method: 'PATCH', body });
    await reload();
    say('Saved');
  };
  $$('[data-role]').forEach((el) =>
    el.addEventListener('change', () => attempt(() => patch(el.dataset.role, { role: el.value }))),
  );
  $$('[data-active]').forEach((el) =>
    el.addEventListener('change', () =>
      attempt(() => patch(el.dataset.active, { isActive: el.checked })),
    ),
  );
  onClick('[data-rename]', async (el) => {
    const u = res.data.find((x) => x.id === el.dataset.rename);
    const name = prompt('Name', u.name);
    if (name) await patch(u.id, { name });
  });
  onClick('[data-reset]', async (el) => {
    const password = prompt(
      'New password (8+ chars, a letter and a number). The user will be signed out.',
    );
    if (!password) return;
    await api(`/users/${el.dataset.reset}/reset-password`, { method: 'POST', body: { password } });
    say('Password reset');
  });
  onSubmit('#user', async (fd) => {
    await api('/users', { method: 'POST', body: fd });
    await reload();
    say('User added');
  });
}

async function accountPage() {
  const shop = await getSettings();
  show(`<h1>Account</h1>
${fields([
  ['Name', user.name],
  ['Email', user.email],
  ['Role', user.role],
])}
<h2>Change password</h2>
<form id="pw" class="form">
<p>Current <input type="password" name="currentPassword" required></p>
<p>New <input type="password" name="newPassword" required></p>
<button>Change password</button>
</form>
<h2>Shop</h2>
${fields([
  ['Shop name', shop.shopName],
  ['Legal name', shop.legalName],
  ['GSTIN', shop.gstin],
  ['State', shop.stateCode],
  ['Phone', shop.phone],
  ['Email', shop.email],
  ['Invoice prefix', shop.invoicePrefix],
  ['PO prefix', shop.purchaseOrderPrefix],
  ['Return prefix', shop.returnPrefix],
])}`);
  onSubmit('#pw', async (fd, form) => {
    await api('/auth/change-password', { method: 'POST', body: fd });
    form.reset();
    say('Password changed');
  });
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
  token = null;
  user = null;
  settings = null;
  go('/login');
}

// ---------------------------------------------------------------------------
// Navigation and router

const NAV = [
  [
    'Overview',
    [
      ['/dashboard', 'Dashboard', 'reports:read', 'dashboard'],
      ['/assistant', 'Assistant', 'assistant:use', 'assistant'],
    ],
  ],
  [
    'Sell',
    [
      ['/pos', 'Point of sale', 'sales:create', 'pos'],
      ['/sales', 'Sales', 'sales:read', 'sales'],
      ['/returns', 'Returns', 'sales:read', 'returns'],
    ],
  ],
  [
    'Stock',
    [
      ['/products', 'Products', 'products:read', 'products'],
      ['/categories', 'Categories', 'products:read', 'categories'],
      ['/inventory', 'Inventory', 'inventory:read', 'inventory'],
      ['/restock', 'Restock', 'forecast:read', 'restock'],
    ],
  ],
  [
    'Buy',
    [
      ['/suppliers', 'Suppliers', 'purchases:read', 'suppliers'],
      ['/purchases', 'Purchase orders', 'purchases:read', 'purchases'],
    ],
  ],
  [
    'People',
    [
      ['/customers', 'Customers', 'customers:read', 'customers'],
      ['/users', 'Users', 'users:manage', 'users'],
    ],
  ],
  ['Insights', [['/reports/sales', 'Reports', 'reports:read', 'reports']]],
];

/** Pages reached from another section's page highlight that section. */
const NAV_ALIASES = {
  '/movements': '/inventory',
  '/adjust': '/inventory',
  '/forecast': '/restock',
};

function renderNav() {
  const here = location.hash.slice(1).split('?')[0];
  const top = '/' + here.split('/')[1];
  const section = NAV_ALIASES[top] ?? top;
  const isHere = (path) => section === '/' + path.split('/')[1];
  const initials = user.name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const groups = NAV.map(([title, items]) => [title, items.filter(([, , p]) => !p || can(p))])
    .filter(([, items]) => items.length)
    .map(([title, items]) => {
      const id = 'nav-' + title.toLowerCase();
      const closed = isGroupClosed(title);
      const links = items
        .map(
          ([path, label, , ic]) =>
            `<a class="nav-link${isHere(path) ? ' current' : ''}" href="#${esc(path)}" data-label="${esc(label)}"${isHere(path) ? ' aria-current="page"' : ''}>${icon(ic)}<span>${esc(label)}</span></a>`,
        )
        .join('');
      return `<div class="nav-group${closed ? ' closed' : ''}" data-group="${esc(title)}">
<button type="button" class="nav-group-head" data-group-toggle aria-expanded="${!closed}" aria-controls="${id}"><span>${esc(title)}</span>${icon('chevron', 14)}</button>
<div class="nav-group-body" id="${id}"><div class="nav-group-inner">${links}</div></div>
</div>`;
    })
    .join('');
  const nav = $('#nav');
  nav.innerHTML = `<div class="nav-head"><a class="brand" href="#/"><span class="brand-mark">${icon('logo', 18)}</span><span class="brand-name">StockSmart</span></a>${collapseButton()}</div>
<nav class="nav-scroll" aria-label="Main"><div class="nav-track"><span class="nav-indicator" aria-hidden="true"></span>${groups}</div></nav>
<div class="nav-foot">
  <a class="user-card${section === '/account' ? ' current' : ''}" href="#/account" data-label="Your account"><span class="avatar">${esc(initials)}</span><span class="user-meta"><strong>${esc(user.name)}</strong><small>${esc(user.role)}</small></span></a>
  <div class="nav-actions">${themeToggle()}<a href="#/logout" class="signout" data-label="Sign out">${icon('logout', 16)}<span>Sign out</span></a></div>
</div>`;
  placeNavIndicator(nav);
}

const ID = '([a-f0-9]{24})';
const ROUTES = [
  ['/', home],
  ['/logout', logout],
  ['/dashboard', dashboardPage, 'reports:read'],
  ['/pos', posPage, 'sales:create'],
  ['/sales', salesPage, 'sales:read'],
  [`/sales/${ID}`, saleDetailPage, 'sales:read'],
  ['/returns', returnsPage, 'sales:read'],
  [`/returns/${ID}`, returnDetailPage, 'sales:read'],
  ['/products', productsPage, 'products:read'],
  ['/products/new', () => productFormPage([]), 'products:write'],
  [`/products/${ID}`, productDetailPage, 'products:read'],
  [`/products/${ID}/edit`, productFormPage, 'products:write'],
  ['/categories', categoriesPage, 'products:read'],
  ['/inventory', inventoryPage, 'inventory:read'],
  ['/movements', movementsPage, 'inventory:read'],
  ['/adjust', adjustPage, 'inventory:adjust'],
  ['/suppliers', suppliersPage, 'purchases:read'],
  ['/purchases', purchasesPage, 'purchases:read'],
  ['/purchases/new', () => purchaseFormPage([]), 'purchases:manage'],
  [`/purchases/${ID}`, purchaseDetailPage, 'purchases:read'],
  [`/purchases/${ID}/edit`, purchaseFormPage, 'purchases:manage'],
  ['/customers', customersPage, 'customers:read'],
  [`/customers/${ID}`, customerDetailPage, 'customers:read'],
  ['/reports/(sales|products|gst|stock)', reportPage, 'reports:read'],
  ['/restock', restockPage, 'forecast:read'],
  ['/restock/plans', plansPage, 'forecast:read'],
  [`/restock/plans/${ID}`, planPage, 'forecast:read'],
  [`/forecast/${ID}`, forecastPage, 'forecast:read'],
  ['/assistant', assistantPage, 'assistant:use'],
  ['/users', usersPage, 'users:manage'],
  ['/account', accountPage],
].map(([pattern, page, perm]) => [new RegExp(`^${pattern}$`), page, perm]);

async function route() {
  const seq = ++routeSeq;
  const [path, search = ''] = (location.hash.slice(1) || '/').split('?');
  const q = new URLSearchParams(search);
  say(flash ?? '');
  flash = null;
  closeNav();
  const isPublic = path === '/login' || path === '/welcome';
  document.body.classList.toggle('is-public', isPublic);
  if (isPublic) resetEnter();
  if (path === '/login') return loginPage();
  if (path === '/welcome') return welcomePage();
  if (!user) {
    try {
      await refreshOnce();
    } catch {
      return go('/login');
    }
  }
  if (seq !== routeSeq) return;
  renderNav();
  const match = ROUTES.map(([re, page, perm]) => [path.match(re), page, perm]).find(([m]) => m);
  if (!match) return show('<h1>Not found</h1>');
  const [m, page, perm] = match;
  if (perm && !can(perm))
    return show('<h1>Not allowed</h1><p>Your role cannot open this page.</p>');
  main.innerHTML = skeleton();
  try {
    await page(m.slice(1), q);
  } catch (err) {
    if (seq === routeSeq) {
      show('');
      say(err.message, true);
    }
  }
}

initEffects();
window.addEventListener('hashchange', route);
route();
