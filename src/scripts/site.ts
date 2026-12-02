// The little JavaScript the blocks need. Everything listens on the document, so it keeps working
// when the editor re-renders the page, and every block still reads without it.

const $$ = <T extends Element>(root: ParentNode, sel: string) => Array.from(root.querySelectorAll<T>(sel));

/* ---------- Tabs: click, and arrow keys / Home / End between tabs ---------- */
function selectTab(tab: HTMLElement, focus = false) {
  const box = tab.closest<HTMLElement>('[data-tabs]');
  if (!box) return;
  for (const t of $$<HTMLElement>(box, ':scope > .tabs__list > [role="tab"]')) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(t.getAttribute('aria-controls') || '');
    if (panel) panel.hidden = !on;
  }
  if (focus) tab.focus();
}
document.addEventListener('click', (e) => {
  const tab = (e.target as Element).closest<HTMLElement>('[data-tabs] [role="tab"]');
  if (tab) selectTab(tab);
});
document.addEventListener('keydown', (e) => {
  const tab = (e.target as Element).closest?.<HTMLElement>('[data-tabs] [role="tab"]');
  if (!tab) return;
  const tabs = $$<HTMLElement>(tab.parentElement!, '[role="tab"]');
  const i = tabs.indexOf(tab);
  const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  selectTab(tabs[(next + tabs.length) % tabs.length], true);
});

/* ---------- Pricing: monthly / yearly ---------- */
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-pricing] [data-set]');
  if (!b) return;
  const box = b.closest<HTMLElement>('[data-pricing]')!;
  box.dataset.period = b.dataset.set;
  for (const x of $$<HTMLElement>(box, '[data-set]')) x.setAttribute('aria-pressed', String(x === b));
});

/* ---------- Slideshow: arrow buttons and the counter ---------- */
const track = (el: Element) => el.closest('[data-slideshow]')?.querySelector<HTMLElement>('.slideshow__track');
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-slideshow] [data-dir]');
  const t = b && track(b);
  if (!t) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  t.scrollBy({ left: Number(b!.dataset.dir) * t.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
});
document.addEventListener('scroll', (e) => {
  const t = e.target as HTMLElement;
  if (!(t instanceof HTMLElement) || !t.classList.contains('slideshow__track')) return;
  const n = t.closest('[data-slideshow]')?.querySelector('[data-current]');
  if (n) n.textContent = String(Math.round(t.scrollLeft / t.clientWidth) + 1);
}, { capture: true, passive: true });

/* ---------- Gallery lightbox: a <dialog> with previous / next, Escape closes ---------- */
let box: HTMLDialogElement | null = null;
let items: HTMLAnchorElement[] = [];
let at = 0;
function show(i: number) {
  at = (i + items.length) % items.length;
  const a = items[at];
  const img = a.querySelector('img');
  box!.querySelector('img')!.src = a.href;
  box!.querySelector('img')!.alt = img?.alt ?? '';
  box!.querySelector('figcaption')!.textContent = a.dataset.caption || '';
  box!.querySelector('.lightbox__count')!.textContent = items.length > 1 ? `${at + 1} / ${items.length}` : '';
}
function lightbox() {
  if (box) return box;
  box = document.createElement('dialog');
  box.className = 'lightbox';
  box.setAttribute('aria-label', 'Photo');
  box.innerHTML = '<figure><img alt=""><figcaption></figcaption></figure><p class="lightbox__count"></p>'
    + '<button type="button" class="lightbox__btn lightbox__prev" aria-label="Previous photo">←</button>'
    + '<button type="button" class="lightbox__btn lightbox__next" aria-label="Next photo">→</button>'
    + '<button type="button" class="lightbox__btn lightbox__close" aria-label="Close">×</button>';
  box.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('.lightbox__prev')) show(at - 1);
    else if (t.closest('.lightbox__next')) show(at + 1);
    else if (t.closest('.lightbox__close') || t === box) box!.close();
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
  document.body.append(box);
  return box;
}
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('[data-lightbox] a.gallery__link');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  items = $$<HTMLAnchorElement>(a.closest('[data-lightbox]')!, 'a.gallery__link');
  lightbox().showModal();
  show(items.indexOf(a));
});

/* ---------- Events that have ended since the site was built: hide them, and bring in the ones
   waiting after them. Dates are the venue's clock time, so this needs the time zone in Site details.
   A list's data-events is how many it shows (blank for all); rows of one data-event show once. ---------- */
const zone = document.documentElement.dataset.tz;
if (zone && !document.querySelector('[data-ps-node]')) {
  const now = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'medium' }).format(new Date()).replace(' ', 'T');
  for (const list of $$<HTMLElement>(document, '[data-events]')) {
    const limit = Number(list.dataset.events) || Infinity;
    const seen = new Set<string>();
    let shown = 0;
    for (const row of $$<HTMLElement>(list, ':scope > [data-event-end]')) {
      const id = row.dataset.event;
      row.hidden = row.dataset.eventEnd! < now || shown >= limit || (!!id && seen.has(id));
      if (row.hidden) continue;
      shown++;
      if (id) seen.add(id);
    }
    list.hidden = !shown;
    const none = list.parentElement!.querySelector<HTMLElement>(':scope > [data-events-none]');
    if (none) none.hidden = shown > 0;
  }
}

/* ---------- Calendar links: subscribe, rather than download, so changed dates come through.
   Built from the address the page is on; without JavaScript these links are the file. ---------- */
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-subscribe]');
  if (!a) return;
  e.preventDefault();
  const webcal = a.href.replace(/^https?:/, 'webcal:');
  if (a.dataset.subscribe === 'google') window.open(`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`, '_blank', 'noopener');
  else location.href = webcal;
});

/* ---------- Donate: typing an "other" amount replaces the chosen one ---------- */
document.addEventListener('input', (e) => {
  const other = e.target as HTMLInputElement;
  if (!other.matches?.('[data-other]')) return;
  const form = other.form!;
  const typed = other.value.trim() !== '';
  other.name = typed ? other.dataset.other! : '';
  for (const r of $$<HTMLInputElement>(form, 'input[type="radio"]')) { if (typed) r.checked = false; }
});
document.addEventListener('change', (e) => {
  const r = e.target as HTMLInputElement;
  if (r.type !== 'radio' || !r.closest('.donate__form')) return;
  const other = r.form!.querySelector<HTMLInputElement>('[data-other]');
  if (other) { other.value = ''; other.name = ''; }
});

/* ---------- Forms: stamp the load time, send in place, show the thank-you ---------- */
const stamp = () => { for (const i of $$<HTMLInputElement>(document, 'form[data-form] input[name="_t"]')) if (!i.value) i.value = String(Date.now()); };
stamp();
document.addEventListener('focusin', (e) => { if ((e.target as Element).closest?.('form[data-form]')) stamp(); });
document.addEventListener('submit', async (e) => {
  const form = e.target as HTMLFormElement;
  if (!form.matches('form[data-form]')) return;
  e.preventDefault();
  if (form.getAttribute('aria-busy') === 'true') return;
  const status = form.querySelector<HTMLElement>('.form__status');
  const say = (msg: string, error = false) => { if (status) { status.textContent = msg; status.classList.toggle('is-error', error); } };
  form.setAttribute('aria-busy', 'true');
  say('Sending…');
  try {
    const res = await fetch(form.action, { method: 'POST', body: new URLSearchParams(new FormData(form) as any), headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'The message was not sent. Please try again.');
    const done = form.parentElement?.querySelector<HTMLElement>('.form__done');
    if (done) { form.hidden = true; done.hidden = false; done.focus(); } else say('Sent. Thank you.');
  } catch (err) {
    say((err as Error).message || 'The message was not sent. Please try again.', true);
    (window as any).turnstile?.reset?.();
  } finally {
    form.removeAttribute('aria-busy');
  }
});

/* ---------- Header: mark the page as scrolled, so a header floating over a video hero turns solid ---------- */
const markScrolled = () => document.documentElement.toggleAttribute('data-scrolled', window.scrollY > 40);
window.addEventListener('scroll', markScrolled, { passive: true });
markScrolled();

/* ---------- Network: dots drifting slowly, joined by faint lines when close (canvas[data-network]) ---------- */
function network(canvas: HTMLCanvasElement) {
  if (canvas.dataset.ready) return;
  canvas.dataset.ready = '1';
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const css = getComputedStyle(canvas);
  const grey = css.getPropertyValue('--color-muted').trim() || '#6b7280';
  const accent = css.getPropertyValue('--color-accent').trim() || '#2453ff';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0, h = 0, raf = 0, visible = true;
  let dots: { x: number; y: number; vx: number; vy: number; r: number; hot: boolean }[] = [];
  const reach = 120;
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const box = canvas.getBoundingClientRect();
    w = box.width; h = box.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(90, Math.max(24, (w * h) / 6500)));
    dots = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
      r: 1.6 + Math.random() * 1.8, hot: i % 9 === 0,
    }));
  }
  function frame() {
    ctx!.clearRect(0, 0, w, h);
    for (const d of dots) {
      d.x += d.vx; d.y += d.vy;
      if (d.x < 0 || d.x > w) d.vx *= -1;
      if (d.y < 0 || d.y > h) d.vy *= -1;
    }
    ctx!.lineWidth = 1;
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        const a = dots[i], b = dots[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist > reach) continue;
        ctx!.globalAlpha = (1 - dist / reach) * 0.45;
        ctx!.strokeStyle = a.hot && b.hot ? accent : grey;
        ctx!.beginPath(); ctx!.moveTo(a.x, a.y); ctx!.lineTo(b.x, b.y); ctx!.stroke();
      }
    }
    for (const d of dots) {
      ctx!.globalAlpha = d.hot ? 0.9 : 0.6;
      ctx!.fillStyle = d.hot ? accent : grey;
      ctx!.beginPath(); ctx!.arc(d.x, d.y, d.hot ? d.r + 1 : d.r, 0, Math.PI * 2); ctx!.fill();
    }
    ctx!.globalAlpha = 1;
    if (!still && visible) raf = requestAnimationFrame(frame);
  }
  size(); frame();
  new ResizeObserver(() => { cancelAnimationFrame(raf); size(); frame(); }).observe(canvas);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible && !still) raf = requestAnimationFrame(frame);
  }).observe(canvas);
}
const startNetworks = () => document.querySelectorAll<HTMLCanvasElement>('canvas[data-network]').forEach(network);
startNetworks();
// The editor re-renders the page in place; pick up any new canvas.
new MutationObserver(startNetworks).observe(document.body, { childList: true, subtree: true });
