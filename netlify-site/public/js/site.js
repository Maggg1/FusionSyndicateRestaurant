// Small page behaviours. Every form also works without them.

/* ---------- movement: short, and none at all if the visitor's device asks for less ---------- */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const move = (el, frames, ms = 220) => (calm.matches ? null : el.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)' }));
const seen = (el) => el.getClientRects().length > 0;
const SHUT = { height: 0, paddingBlock: 0, marginBlock: 0, borderBlockWidth: 0, opacity: 0, overflow: 'hidden' };
const unfold = (el) => move(el, [SHUT, { height: `${el.offsetHeight}px`, overflow: 'hidden' }]);
const fold = (el) => move(el, [{ height: `${el.offsetHeight}px`, overflow: 'hidden' }, SHUT], 180);
const inline = (el) => getComputedStyle(el).display === 'inline';

// A number that changed slides in from the side it came from.
const amount = (text) => Number(text.replace(/[^\d.]/g, ''));
const roll = (el, before) => {
  if (el.matches('button, a') || !seen(el)) return;
  move(el, [{ transform: `translateY(${amount(el.textContent) < amount(before) ? '-' : ''}.6em)`, opacity: 0.2 }, {}], 200);
};

const going = new WeakSet(); // parts on their way out
function leave(el, spot) {
  going.add(el);
  el.inert = true;
  if (calm.matches || !spot) { el.remove(); return; }
  let way;
  if (el.parentElement.matches('.step, .tickets')) {
    // Lift it out of the row, so what stays can close up behind it.
    Object.assign(el.style, { position: 'absolute', top: `${spot.top}px`, right: `${spot.right}px`, width: `${spot.width}px` });
    way = move(el, [{}, { opacity: 0, transform: el.matches('.ticket') ? 'translateY(-14px)' : `translateX(${spot.right}px)` }], 180);
  } else way = inline(el) ? move(el, [{}, { opacity: 0 }], 140) : fold(el);
  way.onfinish = way.oncancel = () => el.remove();
}
function enter(el) {
  if (!seen(el)) return;
  const row = el.parentElement;
  if (row.matches('.step')) move(el, [{ transform: `translateX(${row.clientWidth - el.offsetLeft - el.offsetWidth}px)`, opacity: 0 }, {}], 200);
  else if (row.matches('.tickets')) move(el, [{ transform: 'translateY(14px)', opacity: 0 }, {}]);
  else if (el.matches('i')) move(el, [{ transform: 'scale(.3)', opacity: 0 }, {}], 200);
  else if (inline(el)) move(el, [{ opacity: 0 }, {}]);
  else unfold(el);
}

/* ---------- turning the page on screen into a newer copy of itself ---------- */
const keyed = (parent) => {
  const times = {};
  return [...parent.children].filter((el) => !going.has(el)).map((el) => {
    const key = el.dataset.key ?? (parent.matches('.step') && el.matches('button') ? el.value : `${el.tagName}.${el.className}`);
    times[key] = (times[key] ?? 0) + 1;
    return [`${key} ${times[key]}`, el];
  });
};
const mixed = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());

function settle(old, now) {
  if (old.isEqualNode(now)) return;
  // The checkout form keeps what was typed; only its total changes.
  if (old.matches('form[data-keep]')) { old.querySelector('button.go').textContent = now.querySelector('button.go').textContent; return; }
  for (const name of old.getAttributeNames()) if (!now.hasAttribute(name)) old.removeAttribute(name);
  for (const name of now.getAttributeNames()) if (old.getAttribute(name) !== now.getAttribute(name)) old.setAttribute(name, now.getAttribute(name));
  if (!old.children.length && !now.children.length) {
    const before = old.textContent;
    if (before !== now.textContent) { old.textContent = now.textContent; roll(old, before); }
    return;
  }
  if (mixed(old) || mixed(now)) {
    if (old.innerHTML !== now.innerHTML) old.replaceChildren(...now.childNodes);
    return;
  }

  const have = new Map(keyed(old));
  const want = keyed(now);
  const stays = new Set(want.map(([key]) => key));
  const wall = old.matches('.tickets') && !calm.matches;
  const places = wall && [...have.values()].map((el) => [el, el.getBoundingClientRect()]);
  const tall = old.offsetHeight;

  const out = [...have].filter(([key]) => !stays.has(key)).map(([, el]) => [el, seen(el) && {
    top: el.offsetTop, right: old.clientWidth - el.offsetLeft - el.offsetWidth, width: el.offsetWidth,
  }]);
  out.forEach(([el, spot]) => leave(el, spot));
  const fresh = [];
  let last = null;
  for (const [key, el] of want) {
    const here = have.get(key);
    if (here) settle(here, el); else fresh.push(el);
    const node = here ?? el;
    if (!here || (last && !(last.compareDocumentPosition(node) & 4))) { if (last) last.after(node); else old.prepend(node); }
    last = node;
  }
  fresh.forEach(enter);

  // "Add" is wider than the plus it turns into.
  const plus = old.matches('.step') && (fresh.length || out.length) && old.querySelector('[value=increase]');
  if (plus && fresh.length) move(plus, [{ boxShadow: `-20px 0 ${getComputedStyle(plus).backgroundColor}` }, { boxShadow: `0 0 ${getComputedStyle(plus).backgroundColor}` }], 200);
  else if (plus) move(plus, [{ clipPath: 'inset(0 0 0 20px round 5px)' }, { clipPath: 'inset(0 round 5px)' }], 180);
  if (wall) {
    for (const [el, from] of places) {
      if (going.has(el)) continue;
      const to = el.getBoundingClientRect();
      if (from.left !== to.left || from.top !== to.top) move(el, [{ transform: `translate(${from.left - to.left}px,${from.top - to.top}px)` }, {}], 280);
    }
    if (tall !== old.offsetHeight) move(old, [{ height: `${tall}px` }, { height: `${old.offsetHeight}px` }], 280);
  }
}

// Run a change, and if it took away the button in use, hand focus to the next one.
const holding = (change) => {
  const used = document.activeElement;
  const part = used?.closest('[data-live]');
  change();
  if (!part || (used.isConnected && !used.closest('[inert]'))) return;
  [...part.querySelectorAll('button, a')].find((el) => !el.closest('[inert]') && !el.disabled)?.focus({ preventScroll: true });
};
const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
const swap = (html, only = '[data-live]') => holding(() => {
  const fresh = parse(html);
  document.querySelectorAll(only).forEach((old) => {
    const now = old.isConnected && !old.parentElement.closest('[data-live]') && fresh.querySelector(`[data-live="${old.dataset.live}"]`);
    if (now) settle(old, now);
  });
});

/* ---------- plus and minus ---------- */
// How the buttons look with n in the order, drawn before the site has answered.
const dressed = (form, n) => {
  const next = form.cloneNode(false);
  const button = (value, label, inside) => {
    const el = document.createElement('button');
    for (const [name, text] of Object.entries({ name: 'action', value, 'aria-label': `${label} ${form.dataset.name}` })) el.setAttribute(name, text);
    el.append(inside);
    return el;
  };
  const words = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  next.append(...[...form.querySelectorAll('input')].map((el) => el.cloneNode()));
  if (n > 0) next.append(button('decrease', 'Take away one', '−'), words('b', n));
  next.append(n > 0 ? button('increase', 'Add one more', '+') : button('increase', 'Add', words('span', 'Add')));
  return next;
};
const posts = new Set(); // presses the site hasn't answered yet
let latest = 0;
let first; // the first press starts the order, so quick ones after it wait for that
async function step(form, button) {
  const body = new URLSearchParams([...new FormData(form), ['action', button.value]]);
  const n = Number(form.querySelector('b:not([inert])')?.textContent ?? 0) + (button.value === 'increase' ? 1 : -1);
  const line = form.closest('.slip li');
  if (line && n < 1) line.classList.add('off'); // the answer folds it away
  else if (n <= 99) holding(() => settle(form, dressed(form, n)));
  const turn = ++latest;
  changed();
  const ask = () => fetch(form.getAttribute('action'), { method: 'POST', headers: { 'X-Live': '1' }, body, keepalive: true });
  const press = first ? first.then(ask) : (first = ask());
  posts.add(press);
  const answer = await press.finally(() => posts.delete(press));
  const text = await answer.text();
  if (!answer.ok) throw new Error(String(answer.status));
  if (turn !== latest) return;
  const back = body.get('back');
  changed();
  keep(back, text);
  swap(text, back === location.pathname ? undefined : '[data-live=count]');
  // The page they're most likely to open next, once they stop pressing.
  setTimeout(() => { if (turn === latest) ahead(back === '/cart' ? '/menu_cart' : '/cart'); }, 500);
}

/* ---------- other forms that answer in place, so the page doesn't jump back to the top ---------- */
async function send(form, button) {
  if (form.dataset.busy) return;
  form.dataset.busy = '1';
  const body = new URLSearchParams(new FormData(form));
  if (button?.name) body.set(button.name, button.value);
  changed();
  let answer = await fetch(form.getAttribute('action'), { method: 'POST', body });
  changed();
  if (!answer.ok) throw new Error(String(answer.status));
  if (new URL(answer.url).pathname !== location.pathname) { location.assign(answer.url); return; }
  if (form.dataset.smooth === 'here' && location.search) answer = await fetch(location.href); // keep the chosen dates
  swap(await answer.text());
  delete form.dataset.busy;
}
async function show(change) {
  const url = new URL(location.href);
  change(url.searchParams);
  const answer = await fetch(url);
  if (!answer.ok || answer.redirected) throw new Error(String(answer.status));
  history.replaceState(history.state, '', url);
  shown = plain(url);
  swap(await answer.text());
}

document.addEventListener('submit', (event) => {
  const form = event.target;
  const button = event.submitter;
  if (button?.dataset.confirm && !confirm(button.dataset.confirm)) { event.preventDefault(); return; }
  const run = form.matches('.step') ? () => step(form, button)
    : form.matches('[data-smooth]') ? () => send(form, button)
    : form.matches('.filter') && (() => show((asked) => new FormData(form).forEach((value, name) => (value ? asked.set(name, value) : asked.delete(name)))));
  if (!run) return;
  event.preventDefault();
  run().catch(() => location.reload());
});

document.addEventListener('click', (event) => {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  // Kinds of food: slide to them.
  const link = event.target.closest('.jump a');
  const place = link && document.getElementById(link.hash.slice(1));
  if (place) {
    event.preventDefault();
    const behavior = calm.matches ? 'auto' : 'smooth';
    place.scrollIntoView({ behavior });
    const bar = link.closest('.jump');
    bar.scrollTo({ left: link.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2, behavior });
    history.replaceState(history.state, '', link.hash);
    place.tabIndex = -1;
    place.focus({ preventScroll: true });
  }
  // Finished orders: take the dates off again.
  const clear = event.target.closest('.filter a');
  if (clear) {
    event.preventDefault();
    const boxes = [...clear.closest('form').querySelectorAll('input')];
    boxes.forEach((box) => { box.value = ''; });
    show((asked) => boxes.forEach((box) => asked.delete(box.name))).catch(() => location.reload());
  }
});

/* ---------- tabs and links: change the page without leaving it ---------- */
// Every page is built by a server far from most visitors, so waiting for it is
// what makes a tab feel slow. The tab moves at once, and pages people are likely
// to open are fetched a little ahead. Copies live in memory only, until the page
// is left or reloaded, and any change to the order throws them away.
const plain = (url) => url.pathname + url.search;
const OPEN = ['/', '/menu_cart', '/AboutUs', '/login', '/signup']; // hold nothing private
const WITH_ORDER = ['/', '/menu_cart', '/cart', '/signup']; // show what is in the order
const kept = new Map();
const loading = new Map();
let edition = 0;
let shown = plain(location);
let watch;
function changed() {
  edition += 1;
  loading.clear();
  for (const address of kept.keys()) if (WITH_ORDER.includes(address) || !OPEN.includes(address)) kept.delete(address);
}
const keep = (address, html) => kept.set(address, { html, address, at: Date.now(), edition });
// The page they came in on is the first copy. Never log in or sign up: those
// addresses can be showing the answer to a form, such as a recovery code.
if (OPEN.slice(0, 3).includes(shown)) keep(shown, document.documentElement.outerHTML);
const nothingYet = () => !document.querySelector('[data-live=count] i'); // an empty order page holds nothing private
const usable = (address) => {
  const page = kept.get(address);
  return page && (OPEN.includes(address) || Date.now() - page.at < 15000 || (address === '/cart' && nothingYet())) ? page : null;
};
function load(address, headers = {}) {
  if (loading.has(address)) return loading.get(address);
  const mine = edition;
  const job = (async () => {
    const answer = await fetch(address, { headers });
    const html = await answer.text();
    if (answer.status !== 200 || !answer.headers.get('content-type')?.includes('html')) throw new Error(String(answer.status));
    const page = { html, address: plain(new URL(answer.url)), at: Date.now(), edition: mine };
    if (mine === edition && page.address === address) kept.set(address, page);
    return page;
  })();
  loading.set(address, job);
  job.catch(() => {}).finally(() => { if (loading.get(address) === job) loading.delete(address); });
  return job;
}
let spare = 40; // most pages fetched ahead before the site is opened afresh
const ahead = (address) => {
  if (address === shown || usable(address) || loading.has(address) || posts.size || navigator.connection?.saveData || spare < 1) return;
  spare -= 1;
  load(address, { 'X-Ahead': '1' }).catch(() => {});
};

// The white tab slides to the page that was pressed, before the page is there.
let marker;
function mark(path) {
  const nav = document.querySelector('header nav');
  const from = nav.querySelector('[aria-current]');
  const to = [...nav.querySelectorAll('a')].find((a) => a.pathname === path);
  if (from === (to ?? null)) return;
  const before = marker?.isConnected ? marker.getBoundingClientRect() : from && seen(from) && from.getBoundingClientRect();
  marker?.remove();
  nav.classList.remove('sliding');
  from?.removeAttribute('aria-current');
  to?.setAttribute('aria-current', 'page');
  if (calm.matches || !before || !to || !seen(to)) return;
  const after = to.getBoundingClientRect();
  marker = document.createElement('span');
  marker.className = 'marker';
  going.add(marker); // settle() leaves it alone
  Object.assign(marker.style, { left: `${to.offsetLeft}px`, top: `${to.offsetTop}px`, width: `${after.width}px`, height: `${after.height}px` });
  nav.append(marker);
  nav.classList.add('sliding');
  const mine = marker;
  move(marker, [{ transform: `translateX(${before.left - after.left}px) scaleX(${before.width / after.width})` }, { transform: 'none' }], 200)
    .onfinish = () => { mine.remove(); if (marker === mine) nav.classList.remove('sliding'); };
}

const spots = new Map(); // how far down each page in the history was
let entry = history.state?.entry ?? 'first';
const news = Object.assign(document.createElement('p'), { className: 'sr', role: 'status' });
document.body.append(news);

function paint(page, hash, back) {
  const fresh = parse(page.html);
  const next = fresh.querySelector('main');
  const slip = (root) => [...root.querySelectorAll('.counter .slip, .slip.big')].find((el) => seen(el) && !el.querySelector('.empty'));
  const was = slip(document)?.getBoundingClientRect();
  const top = document.querySelector('.demo-note').offsetHeight; // keeps the bar where it is
  const down = scrollY;
  const inside = document.querySelector('main').contains(document.activeElement);

  if (back === undefined) {
    spots.set(entry, down);
    history.scrollRestoration = 'manual';
    entry = String(Date.now());
    history.pushState({ entry }, '', page.address + hash);
  }
  shown = page.address;
  document.title = news.textContent = fresh.title;
  // A copy from before the last press still has the old number on "My order".
  const count = '[data-live=count]';
  if (page.edition !== edition && fresh.querySelector(count)) {
    fresh.querySelector(count).replaceChildren(...document.querySelector(count).cloneNode(true).childNodes);
    const line = fresh.querySelector('[data-waiting]'); // the same number, in words, on the log in page
    const n = Number(fresh.querySelector(`${count} i`)?.textContent ?? 0);
    if (line) { line.hidden = !n; line.textContent = line.textContent.replace(/\d+ items?/, `${n} ${n === 1 ? 'item' : 'items'}`); }
  }
  const tab = fresh.querySelector('header nav [aria-current]');
  mark(tab && new URL(tab.getAttribute('href'), location.origin).pathname);
  const nav = document.querySelector('header nav');
  settle(nav, fresh.querySelector('header nav'));
  if (marker?.isConnected) nav.classList.add('sliding');
  document.documentElement.classList.add('open'); // the blind is already down
  document.querySelector('main').replaceWith(next);
  start();

  const place = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
  if (place) place.scrollIntoView();
  else scrollTo(0, back ?? Math.min(down, top));
  if (inside) { next.tabIndex = -1; next.focus({ preventScroll: true }); }
  move(next, [{ opacity: 0.35 }, { opacity: 1 }], 140);
  const now = was && slip(next);
  if (now) {
    const to = now.getBoundingClientRect();
    move(now, [{ transform: `translate(${was.left - to.left}px,${was.top - to.top}px)` }, { transform: 'none' }], 260);
  }
}

let turn = 0;
async function visit(address, hash, back) {
  const mine = ++turn;
  mark(new URL(address, location.origin).pathname);
  try {
    // An order that is still being changed comes first, so the next page has it right.
    if (posts.size && !OPEN.slice(2).includes(address)) { await Promise.allSettled([...posts]); if (mine !== turn) return; }
    const copy = usable(address);
    const page = copy ?? await load(address);
    if (mine !== turn) return;
    paint(page, hash, back);
    // A copy is checked against the site right after it's shown: dishes sell out.
    if (!copy || Date.now() - copy.at < (WITH_ORDER.includes(address) ? 1000 : 60000)) return;
    const newer = await load(address).catch(() => null);
    if (!newer || mine !== turn || newer.edition !== edition) return;
    if (newer.address !== address) { location.assign(newer.address); return; }
    if (['/', '/menu_cart'].includes(address)) holding(() => settle(document.querySelector('main'), parse(newer.html).querySelector('main')));
    swap(newer.html);
  } catch {
    if (mine !== turn) return;
    if (plain(location) === address) location.reload(); else location.assign(address + hash);
  }
}

// Links to pages of this site. Logging out always leaves the page for good.
const local = (target) => {
  const link = target.closest?.('a[href]');
  return link && link.origin === location.origin && !link.target && !/^\/(logout|photo)/.test(link.pathname) && !link.closest('.jump, .filter') ? link : null;
};
document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = local(event.target);
  if (!link || (link.hash && plain(link) === shown)) return;
  event.preventDefault();
  if (plain(link) === shown) scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  else visit(plain(link), link.hash);
});
addEventListener('popstate', (event) => {
  spots.set(entry, scrollY);
  entry = event.state?.entry ?? 'first';
  if (plain(location) !== shown) visit(plain(location), location.hash, spots.get(entry) ?? 0);
});
addEventListener('pagehide', () => { history.scrollRestoration = 'auto'; });

// Resting on a link, or touching it, is a good sign it's about to be pressed.
let resting;
document.addEventListener('pointerover', (event) => {
  clearTimeout(resting);
  const link = event.pointerType === 'mouse' && local(event.target);
  if (link) resting = setTimeout(() => ahead(plain(link)), 50);
});
document.addEventListener('pointerdown', (event) => { const link = local(event.target); if (link) ahead(plain(link)); });
// The tabs that hold nothing private are fetched once, after the first page is up.
addEventListener('load', () => setTimeout(async () => {
  for (const link of document.querySelectorAll('header a')) {
    if ((OPEN.includes(link.pathname) || (link.pathname === '/cart' && nothingYet())) && seen(link)) { ahead(plain(link)); await loading.get(plain(link))?.catch(() => {}); }
  }
}, 250));

/* ---------- things on a page that need the script, set up each time a page is shown ---------- */
function start() {
  // "Forgot your password?" opens and closes without a jolt.
  document.querySelectorAll('main details').forEach((box) => {
    const inside = box.querySelector('.inside');
    box.querySelector('summary').addEventListener('click', (event) => {
      if (calm.matches) return;
      event.preventDefault();
      const shutting = box.open && !box.dataset.shutting;
      inside.getAnimations().forEach((a) => a.cancel());
      if (shutting) {
        box.dataset.shutting = '1';
        fold(inside).onfinish = () => { box.open = false; delete box.dataset.shutting; };
      } else {
        delete box.dataset.shutting;
        box.open = true;
        unfold(inside);
      }
    });
  });

  // The tracking page looks again while the order is on its way.
  const watched = () => document.querySelector('[data-poll]');
  clearInterval(watch);
  if (watched()) {
    let looks = 0;
    watch = setInterval(async () => {
      if (!watched() || ++looks > 180) { clearInterval(watch); return; }
      if (document.hidden) return;
      const from = shown;
      const answer = await fetch(location.href).catch(() => null);
      if (answer?.ok && !answer.redirected && from === shown) swap(await answer.text());
    }, 20000);
  }

  // Show or hide a typed password.
  document.querySelectorAll('[data-peek]').forEach((button) => {
    button.hidden = false;
    button.addEventListener('click', () => {
      const box = document.getElementById(button.dataset.peek);
      const show = box.type === 'password';
      box.type = show ? 'text' : 'password';
      button.textContent = show ? 'Hide' : 'Show';
    });
  });

  // Admin: shrink a chosen photo, send it, and pick it for this dish.
  const upload = document.getElementById('upload');
  if (upload) {
    document.querySelector('.upload').hidden = false;
    const say = (text) => { document.getElementById('uploading').textContent = text; };
    upload.addEventListener('change', async () => {
      const [file] = upload.files;
      if (!file) return;
      say('Adding your photo…');
      try {
        const picture = await createImageBitmap(file);
        const side = Math.min(picture.width, picture.height); // dishes are shown square
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = Math.min(side, 900);
        const pen = canvas.getContext('2d');
        pen.fillStyle = '#fff';
        pen.fillRect(0, 0, canvas.width, canvas.height);
        pen.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
        const answer = await fetch('/admin_photo', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
        if (!answer.ok) throw new Error(String(answer.status));
        const { image } = await answer.json();
        const label = document.createElement('label');
        const pick = Object.assign(document.createElement('input'), { type: 'radio', name: 'image', value: image, checked: true });
        label.append(pick, Object.assign(document.createElement('img'), { src: `/photo/${image}`, alt: 'Your photo', width: 92, height: 92 }));
        document.getElementById('photos').children[0].after(label);
        move(label, [{ transform: 'scale(.8)', opacity: 0 }, {}]);
        say('Photo added. Press Save to use it.');
      } catch {
        say('That photo didn’t work. Try a JPG or PNG.');
      }
      upload.value = '';
    });
  }
}
start();

// A photo that won't load leaves its space empty instead of a broken icon.
document.addEventListener('error', (event) => { if (event.target.tagName === 'IMG') event.target.classList.add('lost'); }, true);
