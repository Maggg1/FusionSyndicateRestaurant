// Walks through the whole site over HTTP, the way a visitor would.
//   SITE_URL=http://localhost:8888 npm test
// Set ADMIN_EMAIL and ADMIN_PASSWORD too (same values as the site) to test the
// admin pages. It leaves its test customer, orders and feedback behind.
import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.SITE_URL ?? 'http://localhost:8888').replace(/\/$/, '');
const run = Date.now().toString(36);
// Netlify's local storage sandbox checks and writes in two steps, so tests that
// press a button twice at once are only fair against the real thing.
const atOnce = BASE.startsWith('https:') || process.env.ATOMIC_STORE === '1';

class Visitor {
  cookie = '';
  async send(path, { form, origin = BASE, accept } = {}) {
    const res = await fetch(BASE + path, {
      method: form ? 'POST' : 'GET',
      redirect: 'manual',
      headers: {
        ...(this.cookie && { cookie: this.cookie }),
        ...(form && origin && { origin }),
        ...(accept && { accept }),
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
  first_name: `Test${n}`, last_name: 'Visitor', pNumber: '0123456789', address: '1 Jalan Demo, Kota Kinabalu',
  e_mail: `${n}.${run}@example.com`, password: 'demo-pass-1', password2: 'demo-pass-1', ...extra,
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

test('every picture, style and script a page asks for exists', async () => {
  const guest = new Visitor();
  const wanted = new Set();
  for (const path of ['/', '/menu_cart', '/AboutUs', '/login']) {
    for (const [, url] of (await guest.send(path)).text.matchAll(/(?:src|href)="(\/(?:img|css|js)\/[^"]+)"/g)) wanted.add(url);
  }
  for (const css of [...wanted].filter((u) => u.endsWith('.css'))) {
    for (const [, url] of (await guest.send(css)).text.matchAll(/url\('([^']+)'\)/g)) wanted.add(url);
  }
  assert.ok(wanted.size > 20);
  for (const url of wanted) {
    const res = await fetch(BASE + url);
    assert.equal(res.status, 200, url);
    assert.doesNotMatch(res.headers.get('content-type'), /html/, url);
    await res.arrayBuffer();
  }
});

test('guests are sent to log in', async () => {
  const guest = new Visitor();
  assert.deepEqual(await guest.add(1, 1), { success: false, message: 'Not logged in' });
  for (const path of ['/cart', '/customerprofile', '/payment_gateway', '/Card_Method', '/payment_success', '/adminprofile', '/admin_menu']) {
    assert.equal((await guest.send(path)).to, '/login', path);
  }
  assert.equal((await guest.send('/submit_feedback', { form: { comment: 'hi' } })).to, '/login');
});

test('sign-up checks what is typed and gives a recovery code', async () => {
  assert.match((await amin.send('/signup', { form: person('amin', { password2: 'different' }) })).text, /Passwords do not match/);
  assert.match((await amin.send('/signup', { form: person('amin', { password: 'short', password2: 'short' }) })).text, /at least 8/);
  assert.match((await amin.send('/signup', { form: person('amin', { e_mail: 'nope' }) })).text, /valid email/);
  assert.match((await amin.send('/signup', { form: person('amin', { address: ' ' }) })).text, /every field/);
  const res = await amin.send('/signup', { form: aminForm });
  assert.equal(res.status, 200);
  code = codeIn(res.text);
  assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const again = await amin.send('/signup', { form: { ...aminForm, e_mail: aminForm.e_mail.toUpperCase() } });
  assert.match(again.text, /already registered/);
});

test('log in needs the right password', async () => {
  assert.equal((await amin.login(aminForm.e_mail, 'wrong-pass')).status, 401);
  assert.equal((await amin.login('nobody@example.com', 'wrong-pass')).status, 401);
  const res = await amin.login(aminForm.e_mail, aminForm.password);
  assert.equal(res.to, '/customerprofile');
  assert.match(res.set, /HttpOnly; SameSite=Lax/);
  if (BASE.startsWith('https:')) assert.match(res.set, /Secure/);
  assert.match((await amin.send('/')).text, /Welcome, Testamin \(Customer\)/);
  assert.match((await amin.send('/customerprofile')).text, /No purchase history available/);
});

test('cart adds, changes and removes items at menu prices', async () => {
  assert.deepEqual(await amin.add(1, 1), { success: true, cart_count: 1 });
  assert.deepEqual(await amin.add(2, 2), { success: true, cart_count: 3 });
  assert.equal((await amin.add(1, 0)).success, false);
  assert.equal((await amin.add(1, -5)).success, false);
  assert.equal((await amin.add(1, 1.5)).success, false);
  assert.equal((await amin.add(99999, 1)).message, 'Item not found');
  let cart = (await amin.send('/cart')).text;
  assert.match(cart, /Roasted Chicken - Rm 10\.99 x 1/);
  assert.match(cart, /Total Price: Rm 54\.97/);
  const change = (id, action) => amin.send('/update_cart', { form: { item_id: id, action } });
  await change(1, 'increase');
  await change(2, 'decrease');
  cart = (await amin.send('/cart')).text;
  assert.match(cart, /Total Price: Rm 43\.97/);
  await change(2, 'remove');
  await change(1, 'decrease');
  await change(1, 'decrease');
  assert.match((await amin.send('/cart')).text, /Your cart is empty/);
  assert.equal((await amin.send('/payment_gateway')).to, '/cart');
});

test('several adds at the same moment are all counted', { skip: !atOnce && 'needs the live store' }, async () => {
  await Promise.all([1, 2, 3, 4, 5].map((id) => amin.add(id, 1)));
  assert.equal(JSON.parse((await amin.send('/cart_count')).text).count, 5);
  for (const id of [1, 2, 3, 4, 5]) await amin.send('/update_cart', { form: { item_id: id, action: 'remove' } });
});

for (const [method, page, heading] of [
  ['Cash On Delivery'], ['Credit Card', '/Card_Method', 'Card Payment Gateway'], ['Online Payment', '/Bank_Payment_Gateway', 'Online Payment Gateway'],
]) {
  test(`demo checkout: ${method}`, async () => {
    await amin.add(14, 1);
    await amin.add(9, 2);
    assert.match((await amin.send('/payment_gateway')).text, /Total Price: RM 48\.00/);
    let res = await amin.send('/payment_gateway', { form: { payment_method: method, bank: 'Mega Bank' } });
    if (page) {
      assert.equal(res.to, page);
      const { text } = await amin.send(page);
      assert.match(text, new RegExp(heading));
      assert.match(text, /Mega Bank/);
      assert.doesNotMatch(text, /<input/, 'the pay page must not ask for anything');
      // pressing the button twice makes one order
      const press = () => amin.send(page, { form: {} });
      const presses = atOnce ? await Promise.all([press(), press()]) : [await press(), await press()];
      res = presses.find((r) => r.to === '/payment_success');
    }
    assert.equal(res.to, '/payment_success');
    const invoice = (await amin.send('/payment_success')).text.match(/Invoice Number: <strong>([0-9a-f]{13})</)[1];
    const track = (await amin.send('/trackorder')).text;
    assert.match(track, new RegExp(`#${invoice}`));
    assert.match(track, new RegExp(`data-method="${method}"`));
    assert.match(track, /Buger Ayam Sidap \(x1\) - RM18\.00/);
    assert.match(track, /1 Jalan Demo/);
    assert.match((await amin.send('/cart')).text, /Your cart is empty/);
  });
}

test('purchase history lists each order once', async () => {
  const { text } = await amin.send('/customerprofile');
  assert.equal(text.match(/Buger Ayam Sidap/g).length, 3);
  assert.equal(text.match(/Soft Caramal Pudding/g).length, 3);
  assert.match(text, /Rm30\.00/);
});

test('feedback is saved and typed markup stays text', async () => {
  const res = await amin.send('/submit_feedback', { form: { comment: `<script>alert(1)</script> ${run}` } });
  assert.match(res.to, /sent=1/);
  assert.match((await amin.send('/AboutUs?sent=1')).text, /Feedback submitted successfully/);
});

test('profile details can be changed, but not to somebody else\'s email', async () => {
  const other = new Visitor();
  const otherForm = person('other');
  await other.send('/signup', { form: otherForm });
  const change = (email) => amin.send('/update_profile', {
    form: { first_name: '<b>Amin</b>', last_name: 'Amur', address: '2 Jalan Baru', phone: '0111', email },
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
  const reset = (form) => thief.send('/reset_password', { form: { e_mail: aminForm.e_mail, new_password: 'new-pass-22', ...form } });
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
  assert.match((await fake.send('/')).text, /\(Customer\)/);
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
  assert.equal((await amin.send('/cart')).to, '/login');
});

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
test('admin: menu, purchases and feedback', { skip: !(ADMIN_EMAIL && ADMIN_PASSWORD) && 'no admin details given' }, async () => {
  const admin = new Visitor();
  assert.match((await admin.send('/signup', { form: person('a', { e_mail: ADMIN_EMAIL }) })).text, /already registered/);
  assert.equal((await admin.login(ADMIN_EMAIL, 'not-the-password')).status, 401);
  assert.equal((await admin.login(ADMIN_EMAIL, ADMIN_PASSWORD)).to, '/adminprofile');
  let text = (await admin.send('/adminprofile')).text;
  assert.match(text, /Buger Ayam Sidap/);
  assert.match(text, /&lt;b&gt;Amin&lt;\/b&gt; Amur/);
  assert.match(text, /&lt;script&gt;alert\(1\)/);
  assert.doesNotMatch(text, /<script>alert/);
  assert.doesNotMatch((await admin.send('/adminprofile?start_date=2020-01-01&end_date=2020-01-02')).text, /Buger Ayam/);
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  assert.match((await admin.send(`/adminprofile?start_date=${today}&end_date=${today}`)).text, /Buger Ayam/);
  assert.doesNotMatch((await admin.send('/adminprofile?feedback_email=nobody@example.com')).text, /&lt;script/);
  assert.equal((await admin.add(1, 1)).message, 'Admin accounts cannot order');

  const menu = (form) => admin.send('/admin_menu', { form });
  const name = `Test Dish ${run}`;
  assert.equal((await menu({ action: 'add', name, price: 'abc', category: 'Dessert', image: 'burger.jpg' })).status, 400);
  assert.equal((await menu({ action: 'add', name, price: 5, category: 'Dessert', image: '../../secret' })).status, 400);
  assert.match((await menu({ action: 'add', name, price: 5.5, category: 'Test Food', image: 'burger.jpg' })).to, /done=add/);
  text = (await admin.send('/menu_cart')).text;
  assert.match(text, new RegExp(`${name}</span>\\s*<span class="menu-item-price">RM 5\\.50`));
  const id = (await admin.send('/admin_menu')).text.match(new RegExp(`form="(i\\d+)"[^>]*value="${name}"`))[1].slice(1);
  await menu({ action: 'update', id, name, price: 7.25, image: 'burger.jpg' });
  assert.match((await admin.send('/menu_cart')).text, /RM 7\.25/);
  await menu({ action: 'delete', id });
  assert.doesNotMatch((await admin.send('/menu_cart')).text, new RegExp(name));

  const feedbackId = (await admin.send('/adminprofile')).text.match(/name="feedback_id" value="([^"]+)"/)[1];
  await admin.send('/delete_feedback', { form: { feedback_id: feedbackId } });
  assert.ok(!(await admin.send('/adminprofile')).text.includes(feedbackId));
});
