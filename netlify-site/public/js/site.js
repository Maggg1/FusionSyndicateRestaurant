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
const swap = (html) => holding(() => {
  const fresh = new DOMParser().parseFromString(html, 'text/html');
  document.querySelectorAll('[data-live]').forEach((old) => {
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
let latest = 0;
let first; // the first press starts the order, so quick ones after it wait for that
async function step(form, button) {
  const body = new URLSearchParams([...new FormData(form), ['action', button.value]]);
  const n = Number(form.querySelector('b:not([inert])')?.textContent ?? 0) + (button.value === 'increase' ? 1 : -1);
  const line = form.closest('.slip li');
  if (line && n < 1) line.classList.add('off'); // the answer folds it away
  else if (n <= 99) holding(() => settle(form, dressed(form, n)));
  const turn = ++latest;
  const ask = () => fetch(form.getAttribute('action'), { method: 'POST', headers: { 'X-Live': '1' }, body, keepalive: true });
  const answer = await (first ? first.then(ask) : (first = ask()));
  const text = await answer.text();
  if (!answer.ok) throw new Error(String(answer.status));
  if (turn === latest) swap(text);
}

/* ---------- other forms that answer in place, so the page doesn't jump back to the top ---------- */
async function send(form, button) {
  if (form.dataset.busy) return;
  form.dataset.busy = '1';
  const body = new URLSearchParams(new FormData(form));
  if (button?.name) body.set(button.name, button.value);
  let answer = await fetch(form.getAttribute('action'), { method: 'POST', body });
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
  history.replaceState(null, '', url);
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
    history.replaceState(null, '', link.hash);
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

// "Forgot your password?" opens and closes without a jolt.
document.querySelectorAll('details').forEach((box) => {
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
if (watched()) {
  let looks = 0;
  const timer = setInterval(async () => {
    if (!watched() || ++looks > 180) { clearInterval(timer); return; }
    if (document.hidden) return;
    const answer = await fetch(location.href).catch(() => null);
    if (answer?.ok && !answer.redirected) swap(await answer.text());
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

// A photo that won't load leaves its space empty instead of a broken icon.
document.addEventListener('error', (event) => { if (event.target.tagName === 'IMG') event.target.classList.add('lost'); }, true);
