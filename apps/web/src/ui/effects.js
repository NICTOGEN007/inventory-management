// Motion and interaction layer: theme switching, cursor spotlight on cards,
// gentle tilt, button ripples, page-entry stagger, count-up numbers, the
// sliding nav indicator and the background glow that follows the pointer.
import { icon } from './icons.js';

const root = document.documentElement;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = () => matchMedia('(hover: hover)').matches;

// ---------------------------------------------------------------------------
// Theme

export const themeToggle = (extra = '') =>
  `<button type="button" class="icon-btn theme-toggle ${extra}" data-theme-toggle aria-label="Switch between light and dark theme" title="Toggle theme">${icon('sun')}${icon('moon')}</button>`;

function setTheme(next) {
  root.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {
    // Private mode: the choice just won't survive a reload.
  }
}

function toggleTheme(btn, e) {
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  if (!document.startViewTransition || reduced()) return setTheme(next);
  // Keyboard clicks have no pointer position: grow from the button instead.
  const r = btn.getBoundingClientRect();
  const x = e.detail ? e.clientX : r.left + r.width / 2;
  const y = e.detail ? e.clientY : r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const t = document.startViewTransition(() => setTheme(next));
  t.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 650,
          easing: 'cubic-bezier(.16,1,.3,1)',
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    )
    .catch(() => {});
}

// ---------------------------------------------------------------------------
// Page entry: stagger the new page's blocks in, then count numbers up.

let lastKey = null;

/** Call after replacing the page. Animates only when the route changed. */
export function enter(container, key) {
  const animate = key !== lastKey && !reduced();
  lastKey = key;
  container.classList.remove('enter');
  if (!animate) return;
  let i = 0;
  for (const child of container.children) {
    if (child.classList.contains('bento')) {
      for (const tile of child.children) tile.style.setProperty('--i', Math.min(i++, 14));
    } else {
      child.style.setProperty('--i', Math.min(i++, 14));
    }
  }
  container.classList.add('enter');
  container.querySelectorAll('.stat strong').forEach(countUp);
}

/** Forget the last page so the next render animates (e.g. after logout). */
export const resetEnter = () => {
  lastKey = null;
};

const NUMBER = /^(₹?)(-?[\d,]+)(?:\.(\d+))?$/;

function countUp(el) {
  const m = el.textContent.trim().match(NUMBER);
  if (!m) return;
  const [, prefix, whole, decimals = ''] = m;
  const target = parseFloat(whole.replaceAll(',', '') + (decimals ? '.' + decimals : ''));
  if (!target) return;
  const final = el.textContent;
  // Money keeps its Indian comma grouping while it counts; plain counts stay plain.
  const grouped = whole.includes(',') || prefix === '₹';
  const fmt = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals.length,
    maximumFractionDigits: decimals.length,
    useGrouping: grouped,
  });
  const duration = 900;
  const start = performance.now();
  const step = (now) => {
    if (!el.isConnected) return;
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 4);
    el.textContent = t < 1 ? prefix + fmt.format(target * eased) : final;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------------------
// Page header: title (and subtitle) on the left, the page's actions on the
// right. Pages render "<h1> + actions row"; this lays them out as a header.

const isActionRow = (el) =>
  !!el &&
  (el.matches('.actions') ||
    (el.matches('p') &&
      el.children.length > 0 &&
      [...el.children].every((c) => c.matches('a.btn, button')) &&
      [...el.childNodes].every((n) => n.nodeType !== 3 || !n.textContent.trim())));

export function pageHead(container) {
  const h1 = container.firstElementChild;
  if (!h1 || h1.tagName !== 'H1') return;
  let actions = h1.nextElementSibling;
  let sub = null;
  // "<h1> <p>subtitle</p> <actions>" as well as "<h1> <actions> <p class=sub>"
  if (actions?.matches('p') && !isActionRow(actions) && isActionRow(actions.nextElementSibling)) {
    sub = actions;
    actions = actions.nextElementSibling;
  }
  if (!isActionRow(actions)) return;
  if (!sub && actions.nextElementSibling?.matches('p.sub')) sub = actions.nextElementSibling;
  const head = document.createElement('header');
  head.className = 'page-head';
  const title = document.createElement('div');
  title.className = 'page-title';
  container.insertBefore(head, h1);
  title.append(h1);
  if (sub) title.append(sub);
  actions.classList.remove('actions');
  actions.classList.add('page-actions');
  head.append(title, actions);
}

// ---------------------------------------------------------------------------
// Chart tooltip: any element with data-tip (title) and data-tip-sub (detail)
// shows it on hover or keyboard focus. Text only, never HTML.

let chartTip = null;
function showChartTip(el) {
  chartTip ??= Object.assign(document.createElement('div'), { className: 'chart-tip' });
  if (!chartTip.isConnected) document.body.appendChild(chartTip);
  chartTip.replaceChildren(
    Object.assign(document.createElement('strong'), { textContent: el.dataset.tip }),
    Object.assign(document.createElement('span'), { textContent: el.dataset.tipSub ?? '' }),
  );
  const r = el.getBoundingClientRect();
  const w = chartTip.offsetWidth;
  const x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
  chartTip.style.left = x + 'px';
  chartTip.style.top = r.top - 10 + 'px';
  chartTip.classList.add('show');
}
const hideChartTip = () => chartTip?.classList.remove('show');

// ---------------------------------------------------------------------------
// Loading skeleton shown while a page fetches its data.

export const skeleton = () => `<div class="skeleton-page" aria-busy="true" aria-label="Loading">
  <div class="sk sk-title"></div><div class="sk sk-line"></div>
  <div class="bento">
    <div class="sk sk-card hero"></div><div class="sk sk-card"></div><div class="sk sk-card"></div>
    <div class="sk sk-card wide"></div><div class="sk sk-card wide"></div><div class="sk sk-card wide"></div>
  </div>
</div>`;

// ---------------------------------------------------------------------------
// Sidebar: icon rail, folding groups, and the pill that slides to the
// current item.

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private mode: the choice just won't survive a reload.
    }
  },
};

const railActive = () =>
  root.classList.contains('nav-rail') && matchMedia('(min-width: 901px)').matches;

/** Groups the user folded away, by name. */
export const isGroupClosed = (name) => store.get('navClosed', []).includes(name);

export const collapseButton = () => {
  const rail = root.classList.contains('nav-rail');
  return `<button type="button" class="icon-btn bare nav-collapse" data-nav-collapse aria-expanded="${!rail}" aria-label="${rail ? 'Expand sidebar' : 'Collapse sidebar'}" title="${rail ? 'Expand sidebar' : 'Collapse sidebar'}">${icon('panel')}</button>`;
};

let lastIndicatorY = null;

export function placeNavIndicator(nav, instant = false) {
  const ind = nav.querySelector('.nav-indicator');
  const current = nav.querySelector('.nav-link.current');
  if (!ind) return;
  const hidden = !current || (current.closest('.nav-group.closed') && !railActive());
  if (hidden) {
    ind.style.opacity = '0';
    if (!current) lastIndicatorY = null;
    return;
  }
  const y = current.offsetTop;
  // Size the pill from the item itself, so it hugs it in the wide sidebar
  // and in the icon rail alike.
  ind.style.height = current.offsetHeight + 'px';
  ind.style.width = current.offsetWidth + 'px';
  ind.style.left = current.offsetLeft + 'px';
  if (!instant && lastIndicatorY !== null && lastIndicatorY !== y && !reduced()) {
    ind.style.transition = 'none';
    ind.style.transform = `translateY(${lastIndicatorY}px)`;
    void ind.offsetHeight; // commit the start position before animating
    ind.style.transition = '';
  }
  ind.style.transform = `translateY(${y}px)`;
  ind.style.opacity = '1';
  lastIndicatorY = y;
}

/** Keep the pill glued to its item while the sidebar animates. */
function followIndicator(ms = 480) {
  const nav = document.getElementById('nav');
  const ind = nav?.querySelector('.nav-indicator');
  if (!ind) return;
  const end = performance.now() + ms;
  ind.style.transition = 'opacity 240ms ease';
  const tick = (now) => {
    placeNavIndicator(nav, true);
    if (now < end) requestAnimationFrame(tick);
    else ind.style.transition = '';
  };
  requestAnimationFrame(tick);
}

function toggleRail(btn) {
  const rail = root.classList.toggle('nav-rail');
  store.set('navRail', rail);
  btn.setAttribute('aria-expanded', String(!rail));
  btn.setAttribute('aria-label', rail ? 'Expand sidebar' : 'Collapse sidebar');
  btn.title = rail ? 'Expand sidebar' : 'Collapse sidebar';
  hideTip();
  followIndicator();
}

function toggleGroup(head) {
  if (railActive()) return;
  const group = head.closest('.nav-group');
  const closed = group.classList.toggle('closed');
  head.setAttribute('aria-expanded', String(!closed));
  const name = group.dataset.group;
  const set = new Set(store.get('navClosed', []));
  if (closed) set.add(name);
  else set.delete(name);
  store.set('navClosed', [...set]);
  followIndicator(400);
}

// Tooltips for the icon rail, fixed-positioned so the scroll area can't clip them.
let tip = null;
function showTip(el) {
  if (!railActive()) return;
  const label = el.dataset.label;
  if (!label) return;
  tip ??= Object.assign(document.createElement('div'), { className: 'nav-tip' });
  if (!tip.isConnected) document.body.appendChild(tip);
  tip.textContent = label;
  const r = el.getBoundingClientRect();
  tip.style.left = r.right + 12 + 'px';
  tip.style.top = r.top + r.height / 2 + 'px';
  requestAnimationFrame(() => tip.classList.add('show'));
}
function hideTip() {
  tip?.classList.remove('show');
}

export const closeNav = () => document.body.classList.remove('nav-open');

// ---------------------------------------------------------------------------
// Pointer effects

const SPOT = '.stat, .alert-box';
const TILT = '.stat.hero';
const RIPPLE = '.btn, button:not(.icon-btn, .eye, .nav-group-head), .actions a, .chip, .tab';

function initPointer() {
  let frame = 0;
  let last = null;
  let tilted = null;
  const bg = document.getElementById('bg');

  const run = () => {
    frame = 0;
    const e = last;
    bg?.style.setProperty('--mx', e.clientX + 'px');
    bg?.style.setProperty('--my', e.clientY + 'px');

    const card = e.target.closest?.(SPOT);
    if (card) {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--x', e.clientX - r.left + 'px');
      card.style.setProperty('--y', e.clientY - r.top + 'px');
    }

    const tilt = e.target.closest?.(TILT);
    if (tilted && tilted !== tilt) resetTilt(tilted);
    tilted = tilt;
    if (tilt && !reduced()) {
      const r = tilt.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      tilt.style.setProperty('--ry', `${(x * 5).toFixed(2)}deg`);
      tilt.style.setProperty('--rx', `${(-y * 5).toFixed(2)}deg`);
    }
  };

  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      last = e;
      if (!frame) frame = requestAnimationFrame(run);
    },
    { passive: true },
  );
  document.addEventListener('pointerleave', () => tilted && resetTilt(tilted));
}

function resetTilt(el) {
  el.style.removeProperty('--rx');
  el.style.removeProperty('--ry');
}

function initRipple() {
  document.addEventListener('pointerdown', (e) => {
    if (reduced()) return;
    const el = e.target.closest?.(RIPPLE);
    if (!el || el.disabled) return;
    const r = el.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2;
    const dot = document.createElement('span');
    dot.className = 'ripple';
    dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    el.appendChild(dot);
    dot.addEventListener('animationend', () => dot.remove());
  });
}

// ---------------------------------------------------------------------------
// Scroll reveal (landing page cards)

let observer = null;

export function reveal(scope = document) {
  const items = scope.querySelectorAll('.reveal:not(.in)');
  if (reduced() || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('in'));
    return;
  }
  observer ??= new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      }),
    { threshold: 0.15, rootMargin: '0px 0px -40px 0px' },
  );
  items.forEach((el) => observer.observe(el));
}

// ---------------------------------------------------------------------------

export function initEffects() {
  // Theme toggle buttons can appear anywhere (sidebar, landing, login).
  document.addEventListener('click', (e) => {
    const t = e.target.closest?.('[data-theme-toggle]');
    if (t) toggleTheme(t, e);
    if (e.target.closest?.('[data-nav-toggle]')) document.body.classList.toggle('nav-open');
    if (e.target.closest?.('[data-nav-close]')) closeNav();
    const collapse = e.target.closest?.('[data-nav-collapse]');
    if (collapse) toggleRail(collapse);
    const head = e.target.closest?.('[data-group-toggle]');
    if (head) toggleGroup(head);
  });

  // Chart tooltips.
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (el) showChartTip(el);
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (el && !el.contains(e.relatedTarget)) hideChartTip();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (el) showChartTip(el);
    else hideChartTip();
  });
  addEventListener('scroll', hideChartTip, { passive: true });

  // Rail tooltips on hover and keyboard focus.
  const TIP = '#nav [data-label]';
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.(TIP);
    if (el) showTip(el);
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest?.(TIP);
    if (el && !el.contains(e.relatedTarget)) hideTip();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.(TIP);
    if (el) showTip(el);
    else hideTip();
  });
  addEventListener('hashchange', hideTip);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeNav();
  });

  // Follow the OS theme until the user picks one.
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
    let saved = null;
    try {
      saved = localStorage.getItem('theme');
    } catch {
      // ignore
    }
    if (!saved) root.dataset.theme = e.matches ? 'light' : 'dark';
  });

  // Stop the background animating while the tab is in the background.
  document.addEventListener('visibilitychange', () =>
    root.classList.toggle('bg-paused', document.hidden),
  );

  // Keep the nav pill under the current item when the sidebar resizes.
  addEventListener('resize', () => {
    const nav = document.getElementById('nav');
    if (nav) placeNavIndicator(nav);
  });

  const bar = document.querySelector('.mobile-bar');
  if (bar)
    bar.innerHTML = `<button type="button" class="icon-btn" data-nav-toggle aria-label="Open menu">${icon('menu', 20)}</button>
<a class="brand" href="#/"><span class="brand-mark">${icon('logo', 18)}</span><span>StockSmart</span></a>
${themeToggle()}`;

  if (canHover()) initPointer();
  initRipple();
}
