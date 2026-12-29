// Walks through the whole site over HTTP, the way a visitor would.
//   SITE_URL=http://localhost:8888 npm test
// Set ADMIN_EMAIL and ADMIN_PASSWORD too (same values as the site) to test the
// admin pages. It leaves its test customer, orders and feedback behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BASE = (process.env.SITE_URL ?? 'http://localhost:8888').replace(/\/$/, '');
const said = (text) => text.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ');
const run = Date.now().toString(36);
// Netlify's local storage sandbox checks and writes in two steps, so tests that
// press a button twice at once are only fair against the real thing.
const atOnce = BASE.startsWith('https:') || process.env.ATOMIC_STORE === '1';

class Visitor {
  cookie = '';
  async send(path, { form, origin = BASE, accept, live } = {}) {
    const res = await fetch(BASE + path, {
      method: form ? 'POST' : 'GET',
      redirect: 'manual',
      headers: {
        ...(this.cookie && { cookie: this.cookie }),
        ...(form && origin && { origin }),
        ...(accept && { accept }),
        ...(live && { 'x-live': '1' }),
      },
      body: form && new URLSearchParams(form),
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    return { status: res.status, to: res.headers.get('location'), text: await res.text(), set, headers: res.headers };
  }
  add(id, quantity) {
    return this.send('/add_to_cart', { form: { item_id: id, quantity }, accept: 'application/json' }).then((r) => JSON.parse(r.text));
  }
  login(email, password) { return this.send('/login', { form: { e_mail: email, password } }); }
}
const person = (n, extra = {}) => ({
  name: `Test${n} Visitor`, pNumber: '0123456789',
  e_mail: `${n}.${run}@example.com`, password: 'demo-pass-1', ...extra,
});
const codeIn = (text) => text.match(/recovery-code">([A-Z0-9-]+)</)?.[1];

const amin = new Visitor();
const aminForm = person('amin');
let code;

test('public pages open, including the old .php addresses', async () => {
  const guest = new Visitor();
  for (const path of ['/', '/index.php', '/index.html', '/menu_cart', '/menu_cart.php', '/AboutUs', '/AboutUs.php', '/login', '/signup', '/trackorder']) {
    const res = await guest.send(path);
    assert.equal(res.status, 200, path);
    assert.match(res.text, /Student project demo/, path);
  }
  assert.equal((await guest.send('/nothing-here')).status, 404);
  assert.match((await guest.send('/AboutUs')).text, /Fusion Syndicate Online Ordering System/);
  assert.doesNotMatch((await guest.send('/AboutUs')).text, /Developed by/);
});

test('the style and script version matches the files', () => {
  const sum = createHash('sha256');
  for (const file of ['css/site.css', 'js/site.js']) sum.update(readFileSync(new URL(`../public/${file}`, import.meta.url)));
  const [, version] = readFileSync(new URL('../src/views.mjs', import.meta.url), 'utf8').match(/VERSION = '(\w+)'/);
  assert.equal(version, sum.digest('hex').slice(0, 8), 'put this in VERSION in src/views.mjs');
});

test('every picture, style and script a page asks for exists', async () => {
  const guest = new Visitor();
  const wanted = new Set();
  for (const path of ['/', '/menu_cart', '/AboutUs', '/login', '/cart']) {
    for (const [, url] of (await guest.send(path)).text.matchAll(/(?:src|href)="(\/(?:img|css|js|fonts)\/[^"]+)"/g)) wanted.add(url);
  }
  for (const css of [...wanted].filter((u) => u.endsWith('.css'))) {
    for (const [, url] of (await guest.send(css)).text.matchAll(/url\('([^']+)'\)/g)) wanted.add(url);
  }
  assert.ok(wanted.size >= 16, `only ${wanted.size}`);
  for (const url of wanted) {
    const res = await fetch(BASE + url);
    assert.equal(res.status, 200, url);
    assert.doesNotMatch(res.headers.get('content-type'), /html/, url);
    await res.arrayBuffer();
  }
});

test('guests can fill an order, and need an account only to send it', async () => {
  const guest = new Visitor();
  for (const path of ['/customerprofile', '/Card_Method', '/adminprofile', '/admin_menu']) {
    assert.equal((await guest.send(path)).to, '/login', path);
  }
  assert.equal((await guest.send('/submit_feedback', { form: { comment: 'hi' } })).to, '/login');
  assert.match(said((await guest.send('/cart')).text), /Nothing here yet/);
  assert.deepEqual(await guest.add(4, 2), { success: true, cart_count: 2 });
  assert.match(guest.cookie, /fusion_session=/);
  const { text } = await guest.send('/cart');
  assert.match(said(text), /Nasi Lemak RM 15\.90 each RM 31\.80/);
  assert.match(text, /Who’s it for/);
  assert.doesNotMatch(text, /name="address"/);
  assert.equal((await guest.send('/payment_gateway', { form: { payment_method: 'Cash On Delivery', address: 'x' } })).to, '/login');
  assert.match(said((await guest.send('/login')).text), /Your 2 items will be waiting/);
  assert.match((await new Visitor().send('/login')).text, /<p class="lead" data-waiting hidden>/, 'nothing said about an empty order');
  // the order comes along when they sign up
  const joined = await guest.send('/signup', { form: person('guest') });
  assert.match(joined.text, /Continue to my order/);
  assert.match(said((await guest.send('/cart')).text), /Total RM 31\.80/);
  // and when they log in
  const back = new Visitor();
  await back.add(3, 1);
  assert.equal((await back.login(person('guest').e_mail, 'demo-pass-1')).to, '/cart');
  assert.match(said((await back.send('/cart')).text), /Bakso Special .* Total RM 15\.00/);
});

test('only pages without a session are kept near visitors', async () => {
  const kept = (r) => r.headers.get('netlify-cdn-cache-control');
  const guest = new Visitor();
  for (const path of ['/AboutUs', '/login', '/signup', '/cart']) {
    const res = await guest.send(path);
    assert.match(kept(res), /public/, path);
    assert.match(res.headers.get('netlify-vary'), /cookie=fusion_session/, path);
    assert.equal(res.set, null, path);
  }
  for (const path of ['/', '/menu_cart', '/trackorder', '/AboutUs?sent=1', '/nope']) assert.equal(kept(await guest.send(path)), null, path);
  await guest.add(4, 1);
  for (const path of ['/', '/menu_cart', '/AboutUs', '/login', '/signup', '/cart']) assert.equal(kept(await guest.send(path)), null, `${path} with an order`);
});

test('sign-up checks what is typed, gives a recovery code and logs in', async () => {
  assert.match((await amin.send('/signup', { form: person('amin', { password: 'short' }) })).text, /at least 8/);
  assert.match((await amin.send('/signup', { form: person('amin', { e_mail: 'nope' }) })).text, /doesn’t look right/);
  assert.match((await amin.send('/signup', { form: person('amin', { name: ' ' }) })).text, /every box/);
  const res = await amin.send('/signup', { form: aminForm });
  assert.equal(res.status, 200);
  code = codeIn(res.text);
  assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.match((await amin.send('/customerprofile')).text, /Hello, Testamin/);
  const again = await new Visitor().send('/signup', { form: { ...aminForm, e_mail: aminForm.e_mail.toUpperCase() } });
  assert.match(again.text, /already has an account/);
});

test('log in needs the right password', async () => {
  const visitor = new Visitor();
  assert.equal((await visitor.login(aminForm.e_mail, 'wrong-pass')).status, 401);
  assert.equal((await visitor.login('nobody@example.com', 'wrong-pass')).status, 401);
  const res = await visitor.login(aminForm.e_mail, aminForm.password);
  assert.equal(res.to, '/customerprofile');
  assert.match(res.set, /HttpOnly; SameSite=Lax/);
  if (BASE.startsWith('https:')) assert.match(res.set, /Secure/);
  assert.match((await visitor.send('/')).text, /class="who">Testamin/);
  assert.match(said((await visitor.send('/customerprofile')).text), /No orders yet/);
});

test('cart adds, changes and removes items at menu prices', async () => {
  assert.deepEqual(await amin.add(1, 1), { success: true, cart_count: 1 });
  assert.deepEqual(await amin.add(2, 2), { success: true, cart_count: 3 });
  assert.equal((await amin.add(1, 0)).success, false);
  assert.equal((await amin.add(1, -5)).success, false);
  assert.equal((await amin.add(1, 1.5)).success, false);
  assert.equal((await amin.add(99999, 1)).message, 'Item not found');
  const total = async () => said((await amin.send('/cart')).text).match(/Total RM ([\d.]+)/)?.[1];
  assert.equal(await total(), '54.97');
  const change = (id, action, more = {}) => amin.send('/update_cart', { form: { item_id: id, action, ...more } });
  assert.equal((await change(1, 'increase', { back: '/menu_cart' })).to, '/menu_cart#d1');
  assert.equal((await change(2, 'decrease', { back: 'https://evil.example' })).to, '/cart');
  assert.equal(await total(), '43.97');
  await change(2, 'remove');
  await change(1, 'decrease');
  await change(1, 'decrease');
  await change(1, 'decrease');
  await change(99999, 'increase');
  assert.match(said((await amin.send('/cart')).text), /Nothing here yet/);
  assert.equal((await amin.send('/payment_gateway', { form: { payment_method: 'Cash On Delivery', address: 'x' } })).to, '/trackorder?new=1');
  assert.match(said((await amin.send('/trackorder')).text), /haven’t ordered anything/);
});

test('plus and minus answer with the changed page when the script asks', async () => {
  const guest = new Visitor();
  const press = (action) => guest.send('/update_cart', { form: { item_id: 4, action, back: '/menu_cart' }, live: true });
  const first = await press('increase');
  assert.equal(first.status, 200);
  assert.match(first.set, /fusion_session/);
  assert.match(said(first.text), /Your order 1 Nasi Lemak 15\.90/);
  assert.match(said((await press('increase')).text), /2 Nasi Lemak 31\.80/);
  await press('decrease');
  assert.match(said((await press('decrease')).text), /Nothing yet/);
});

test('several adds at the same moment are all counted', { skip: !atOnce && 'needs the live store' }, async () => {
  await Promise.all([1, 2, 3, 4, 5].map((id) => amin.add(id, 1)));
  assert.equal(JSON.parse((await amin.send('/cart_count')).text).count, 5);
  for (const id of [1, 2, 3, 4, 5]) await amin.send('/update_cart', { form: { item_id: id, action: 'remove' } });
});

for (const [method, page, heading] of [
  ['Cash On Delivery'], ['Credit Card', '/Card_Method', 'Pay by card'], ['Online Payment', '/Bank_Payment_Gateway', 'Pay with Mega Bank'],
]) {
  test(`demo checkout: ${method}`, async () => {
    await amin.add(14, 1);
    await amin.add(9, 2);
    const send = (more = {}) => amin.send('/payment_gateway', { form: { payment_method: method, bank: 'Mega Bank', address: '1 Jalan Demo, Kota Kinabalu', note: `Gate <b>${run}</b>`, ...more } });
    const missing = await send({ address: ' ' });
    assert.equal(missing.status, 400);
    assert.match(missing.text, /Please add an address/);
    assert.equal((await send({ payment_method: 'Shells' })).status, 400);
    let res = await send();
    if (page) {
      assert.equal(res.to, page);
      const { text } = await amin.send(page);
      assert.match(text, new RegExp(heading));
      assert.match(text, /RM 48\.00/);
      assert.doesNotMatch(text, /<input/, 'the pay page must not ask for anything');
      // pressing the button twice makes one order
      const press = () => amin.send(page, { form: {} });
      const presses = atOnce ? await Promise.all([press(), press()]) : [await press(), await press()];
      res = presses.find((r) => r.to === '/trackorder?new=1');
    }
    assert.equal(res.to, '/trackorder?new=1');
    const { text } = await amin.send('/trackorder?new=1');
    const track = said(text);
    assert.match(track, /Got it, thank you/);
    assert.match(track, /2 Soft Caramel Pudding 30\.00 1 Burger Ayam Sedap 18\.00 Total RM 48\.00/);
    assert.match(track, /1 Jalan Demo/);
    assert.match(text, /Gate &lt;b&gt;/);
    assert.equal(/ready for the rider/.test(track), method === 'Cash On Delivery');
    assert.match(said((await amin.send('/cart')).text), /Nothing here yet/);
  });
}

test('the profile lists each order once, and an order can be repeated', async () => {
  const { text } = await amin.send('/customerprofile');
  assert.equal(text.match(/Burger Ayam Sedap/g).length, 3);
  assert.match(text, />1 Jalan Demo, Kota Kinabalu<\/textarea>/, 'the address is remembered');
  const invoice = text.match(/name="invoice" value="([^"]+)"/)[1];
  assert.equal((await amin.send('/order_again', { form: { invoice } })).to, '/cart');
  assert.match(said((await amin.send('/cart')).text), /Total RM 48\.00/);
  for (const id of [14, 9]) await amin.send('/update_cart', { form: { item_id: id, action: 'remove' } });
  // somebody else's order number gets nothing
  const other = new Visitor();
  await other.send('/signup', { form: person('nosy') });
  assert.equal((await other.send('/order_again', { form: { invoice } })).to, '/menu_cart');
  assert.match(said((await other.send(`/trackorder?order=${invoice}`)).text), /haven’t ordered anything/);
});

test('feedback is saved and typed markup stays text', async () => {
  const res = await amin.send('/submit_feedback', { form: { comment: `<script>alert(1)</script> ${run}` } });
  assert.match(res.to, /sent=1/);
  assert.match((await amin.send('/AboutUs?sent=1')).text, /we got your message/);
});

test('profile details can be changed, but not to somebody else\'s email', async () => {
  const other = new Visitor();
  const otherForm = person('other');
  await other.send('/signup', { form: otherForm });
  const change = (email) => amin.send('/update_profile', {
    form: { name: '<b>Amin</b> Amur', address: '2 Jalan Baru', phone: '0111', email },
  });
  assert.equal((await change(otherForm.e_mail)).status, 409);
  assert.equal((await change('bad')).status, 400);
  const moved = `moved.${run}@example.com`;
  assert.equal((await change(moved)).to, '/customerprofile?success=1');
  const { text } = await amin.send('/customerprofile');
  assert.match(text, /&lt;b&gt;Amin&lt;\/b&gt; Amur/);
  assert.doesNotMatch(text, /<b>Amin/);
  assert.equal((await new Visitor().login(aminForm.e_mail, aminForm.password)).status, 401);
  assert.equal((await new Visitor().login(moved, aminForm.password)).to, '/customerprofile');
  aminForm.e_mail = moved;
});

test('GAP 1 closed: an email alone cannot reset a password', async () => {
  const thief = new Visitor();
  const reset = (form) => thief.send('/reset_password', { form: { reset_mail: aminForm.e_mail, new_password: 'new-pass-22', ...form } });
  assert.equal((await reset({})).status, 400);
  assert.equal((await reset({ code: 'AAAA-AAAA-AAAA' })).status, 401);
  assert.equal((await new Visitor().login(aminForm.e_mail, 'new-pass-22')).status, 401);
  const res = await reset({ code: code.toLowerCase() });
  assert.equal(res.status, 200);
  assert.notEqual(codeIn(res.text), code);
  assert.equal((await reset({ code })).status, 401, 'a used code stops working');
  assert.equal((await amin.send('/customerprofile')).to, '/login', 'old sessions are signed out');
  assert.equal((await new Visitor().login(aminForm.e_mail, aminForm.password)).status, 401);
  assert.equal((await amin.login(aminForm.e_mail, 'new-pass-22')).to, '/customerprofile');
});

test('GAP 2 closed: a ".admin" email is an ordinary customer', async () => {
  const fake = new Visitor();
  const form = person('x', { e_mail: `boss.admin.${run}@fusion.com`, role: 'admin' });
  await fake.send('/signup', { form });
  assert.equal((await fake.login(form.e_mail, form.password)).to, '/customerprofile');
  assert.doesNotMatch((await fake.send('/')).text, /Edit menu/);
  for (const path of ['/adminprofile', '/admin_menu']) assert.equal((await fake.send(path)).to, '/customerprofile');
  assert.equal((await fake.send('/admin_menu', { form: { action: 'delete', id: 1 } })).to, '/customerprofile');
  assert.match((await fake.send('/menu_cart')).text, /Roasted Chicken/);
});

test('forms sent from another site are refused', async () => {
  const form = { item_id: 1, quantity: 1 };
  assert.equal((await amin.send('/add_to_cart', { form, origin: 'https://evil.example' })).status, 400);
  assert.equal((await amin.send('/add_to_cart', { form, origin: null })).status, 400);
});

test('logging out ends the session for good', async () => {
  const old = amin.cookie;
  assert.equal((await amin.send('/logout')).to, '/');
  amin.cookie = old;
  assert.equal((await amin.send('/customerprofile')).to, '/login');
});

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
const skip = !(ADMIN_EMAIL && ADMIN_PASSWORD) && 'no admin details given';
const admin = new Visitor();
test('admin: orders and feedback', { skip }, async () => {
  assert.match((await admin.send('/signup', { form: person('a', { e_mail: ADMIN_EMAIL }) })).text, /already has an account/);
  assert.equal((await admin.login(ADMIN_EMAIL, 'not-the-password')).status, 401);
  assert.equal((await admin.login(ADMIN_EMAIL, ADMIN_PASSWORD)).to, '/adminprofile');
  const text = (await admin.send('/adminprofile')).text;
  assert.match(text, /Burger Ayam Sedap/);
  assert.match(text, /&lt;b&gt;Amin&lt;\/b&gt; Amur/);
  assert.match(text, /&lt;script&gt;alert\(1\)/);
  assert.doesNotMatch(text, /<script>alert/);
  assert.doesNotMatch((await admin.send('/adminprofile?feedback_email=nobody@example.com')).text, /&lt;script/);
  assert.equal((await admin.add(1, 1)).message, 'Admin accounts cannot order');
  const feedbackId = text.match(/name="feedback_id" value="([^"]+)"/)[1];
  await admin.send('/delete_feedback', { form: { feedback_id: feedbackId } });
  assert.ok(!(await admin.send('/adminprofile')).text.includes(feedbackId));
});

test('admin: an order moves one step at a time and the customer sees it', { skip }, async () => {
  const customer = new Visitor();
  await customer.send('/signup', { form: person('hungry') });
  await customer.add(13, 3);
  await customer.send('/payment_gateway', { form: { payment_method: 'Cash On Delivery', address: '3 Jalan Demo' } });
  const status = async () => (await customer.send('/trackorder')).text.match(/data-status="(\w+)"/)[1];
  assert.equal(await status(), 'received');
  const keyOf = (text) => text.split('class="ticket"').find((t) => t.includes('Testhungry')).match(/name="key" value="([^"]+)"/)[1];
  const key = keyOf((await admin.send('/adminprofile')).text);
  const move = (to, who = admin) => who.send('/admin_order', { form: { key, to } });
  await move('delivered');
  assert.equal(await status(), 'received', 'no skipping');
  await move('cooking', customer);
  assert.equal(await status(), 'received', 'customers cannot move orders');
  await move('cooking');
  await move('cooking');
  assert.equal(await status(), 'cooking');
  await move('received');
  assert.equal(await status(), 'received');
  for (const to of ['cooking', 'way', 'delivered']) await move(to);
  assert.equal(await status(), 'delivered');
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  assert.match((await admin.send(`/adminprofile?start_date=${today}&end_date=${today}`)).text, /3 × Seri Muka Indah/);
  assert.doesNotMatch((await admin.send('/adminprofile?start_date=2020-01-01&end_date=2020-01-02')).text, /3 × Seri Muka/);
  assert.match(said((await customer.send('/')).text), /Same again, Testhungry/);
});

test('admin: add, change, sell out, photograph and delete a dish', { skip }, async () => {
  const menu = (form) => admin.send('/admin_menu', { form });
  const name = `Test Dish ${run}`;
  const dish = { name, price: 5.5, category: 'Test Food', about: 'Only for the test', image: 'burger.jpg' };
  assert.equal((await menu({ action: 'add', ...dish, price: 'abc' })).status, 400);
  assert.equal((await menu({ action: 'add', ...dish, image: '../../secret' })).status, 400);
  assert.match((await menu({ action: 'add', ...dish })).to, /done=add/);
  assert.match(said((await admin.send('/menu_cart')).text), new RegExp(`${name} Only for the test RM 5\\.50`));
  const id = Number((await admin.send('/admin_menu')).text.split('class="adish"').find((t) => t.includes(name)).match(/name="id" value="(\d+)"/)[1]);
  assert.match((await admin.send(`/admin_menu?edit=${id}`)).text, /value="Only for the test"/);

  const photo = await fetch(`${BASE}/admin_photo`, { method: 'POST', headers: { cookie: admin.cookie, origin: BASE, 'content-type': 'image/jpeg' }, body: new Uint8Array([255, 216, 255, 224, 1, 2, 3]) });
  const { image } = await photo.json();
  assert.match(image, /^up_[0-9a-f]{16}\.jpg$/);
  const served = await fetch(`${BASE}/photo/${image}`);
  assert.equal(served.headers.get('content-type'), 'image/jpeg');
  assert.equal((await served.arrayBuffer()).byteLength, 7);
  assert.equal((await fetch(`${BASE}/photo/up_0000000000000000.jpg`)).status, 404);
  const fake = await fetch(`${BASE}/admin_photo`, { method: 'POST', headers: { cookie: admin.cookie, origin: BASE, 'content-type': 'image/jpeg' }, body: '<script>' });
  assert.equal(fake.status, 400);
  await menu({ action: 'update', id, ...dish, price: 7.25, image });
  const { text } = await admin.send('/menu_cart');
  assert.match(text, /RM 7\.25/);
  assert.match(text, new RegExp(`/photo/${image}`));

  const guest = new Visitor();
  await guest.add(id, 1);
  await guest.add(13, 1);
  await menu({ action: 'sold_out', id });
  assert.equal((await new Visitor().add(id, 1)).message, 'That dish is sold out');
  assert.match(said((await guest.send('/cart')).text), new RegExp(`${name} just sold out.*Total RM 3\\.00`));
  assert.doesNotMatch((await guest.send('/cart')).text, /just sold out/, 'said once');
  await menu({ action: 'back', id });
  assert.equal((await guest.add(id, 1)).success, true);
  await menu({ action: 'delete', id });
  assert.doesNotMatch((await admin.send('/menu_cart')).text, new RegExp(name));
});
