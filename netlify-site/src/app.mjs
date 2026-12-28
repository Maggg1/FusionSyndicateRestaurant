import * as db from './store.mjs';
import * as view from './views.mjs';
import { hashSecret, checkSecret, newRecoveryCode, cleanCode, adminAccount, sameText } from './auth.mjs';

const COOKIE = 'fusion_session';
const BANKS = ['Awesome Bank', 'Mega Bank', 'Super Bank', 'Trust Bank'];
const METHODS = ['Cash On Delivery', 'Credit Card', 'Online Payment'];
const MAX_QUANTITY = 99;

/* ---------- requests and responses ---------- */
const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; " +
    "frame-src https://www.youtube.com https://www.youtube-nocookie.com; " +
    "form-action 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'",
};
const page = (body, status = 200, extra = {}) =>
  new Response(String(body), { status, headers: { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8', ...extra } });
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...HEADERS, 'Content-Type': 'application/json' } });
const go = (to, extra = {}) => new Response(null, { status: 303, headers: { ...HEADERS, Location: to, ...extra } });
const problem = (title, text, status) => page(view.message({ title, text }), status);

function cookie(ctx, value, seconds) {
  const secure = ctx.url.protocol === 'https:' ? '; Secure' : '';
  return { 'Set-Cookie': `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}` };
}
const readCookie = (request) =>
  (request.headers.get('cookie') ?? '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1];

// Tidy one line of typed text and cap its length.
const line = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
const isEmail = (value) => /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(value);

/* ---------- who is asking ---------- */
async function whoIs(secret) {
  const session = await db.getSession(secret);
  if (!session) return {};
  if (session.role === 'admin') {
    const admin = adminAccount();
    if (!admin || admin.stamp !== session.stamp) return {}; // admin details changed since
    return { session, me: { id: 'admin', role: 'admin', first_name: 'Site', last_name: 'Admin', email: admin.email } };
  }
  const user = await db.getUser(session.user_id);
  if (!user || user.version !== session.version) return {}; // password was reset since
  return { session, me: { ...user, role: 'customer' } };
}

const startSession = async (ctx, data) => {
  if (ctx.secret) await db.endSession(ctx.secret);
  return cookie(ctx, await db.createSession(data), db.SESSION_HOURS * 3600);
};

/* ---------- menu and cart helpers ---------- */
const byCategory = (items) => {
  const groups = new Map();
  for (const item of items) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups];
};
const cartCount = (cart = {}) => Object.values(cart).reduce((sum, n) => sum + n, 0);

// Prices always come from the menu, never from the visitor.
async function cartLines(cart = {}) {
  const items = (await db.getMenu())
    .filter((item) => cart[item.id] > 0)
    .map((item) => ({ ...item, quantity: cart[item.id] }));
  const cents = items.reduce((sum, i) => sum + Math.round(i.price * 100) * i.quantity, 0);
  return { items, total: cents / 100 };
}

/* ---------- pages ---------- */
const routes = {};
const get = (path, run, need) => { routes[`GET ${path.toLowerCase()}`] = { run, need }; };
const post = (path, run, need) => { routes[`POST ${path.toLowerCase()}`] = { run, need }; };

get('/', async ({ me }) => {
  const featured = (await db.getMenu()).filter((i) => ['Limited Order', 'Dessert'].includes(i.category)).slice(0, 5);
  return page(view.home({ me, featured }));
});

get('/menu_cart', async ({ me, session }) => {
  const items = (await db.getMenu()).filter((i) => i.category !== 'Fresh Drink');
  return page(view.menu({ me, categories: byCategory(items), count: cartCount(session?.cart) }));
});

get('/AboutUs', ({ me, url }) => page(view.about({ me, sent: url.searchParams.has('sent') })));

post('/submit_feedback', async ({ me, form }) => {
  const comment = String(form.comment ?? '').trim().slice(0, 1000);
  if (!comment) return page(view.about({ me, error: 'Please write a message first.' }), 400);
  if (!(await db.allow('feedback', me.id, 10, 60))) return page(view.about({ me, error: 'That is a lot of feedback. Please try again later.' }), 429);
  await db.addFeedback({ customer_id: me.id, name: me.first_name, email: me.email, comment });
  return go('/AboutUs?sent=1#contact');
}, 'user');

/* ---------- accounts ---------- */
get('/login', ({ me, url }) => {
  if (me) return go(me.role === 'admin' ? '/adminprofile' : '/customerprofile');
  return page(view.login({ forgot: url.searchParams.has('forgot') }));
});

post('/login', async (ctx) => {
  const email = line(ctx.form.e_mail, 100).toLowerCase();
  const password = String(ctx.form.password ?? '').slice(0, 200);
  if (!email || !password) return page(view.login({ error: 'Email and password are required!' }), 400);
  if (!(await db.allow('login', ctx.ip, 60, 15))) return page(view.login({ error: 'Too many tries. Please wait 15 minutes.' }), 429);

  const admin = adminAccount();
  if (admin && email === admin.email) {
    if (!sameText(password, admin.password)) return page(view.login({ error: 'Wrong email or password.' }), 401);
    return go('/adminprofile', await startSession(ctx, { role: 'admin', stamp: admin.stamp }));
  }
  const user = await db.getUserByEmail(email);
  if (!(await checkSecret(password, user?.password))) return page(view.login({ error: 'Wrong email or password.' }), 401);
  return go('/customerprofile', await startSession(ctx, { role: 'customer', user_id: user.id, version: user.version }));
});

get('/signup', () => page(view.signup({})));

post('/signup', async (ctx) => {
  const { form } = ctx;
  const old = {
    first_name: line(form.first_name, 50), last_name: line(form.last_name, 50),
    pNumber: line(form.pNumber, 15), address: line(form.address, 300), e_mail: line(form.e_mail, 100),
  };
  const refuse = (error, status = 400) => page(view.signup({ error, old }), status);
  const password = String(form.password ?? '');
  if (Object.values(old).some((v) => !v)) return refuse('Please fill in every field.');
  if (!isEmail(old.e_mail)) return refuse('Please enter a valid email.');
  if (password.length < 8 || password.length > 200) return refuse('Please choose a password of at least 8 characters.');
  if (password !== form.password2) return refuse('Passwords do not match. Please try again.');
  if (!(await db.allow('signup', ctx.ip, 40, 60))) return refuse('Too many sign-ups from here. Please try again later.', 429);

  const taken = 'This email is already registered. Please use a different email.';
  if (old.e_mail.toLowerCase() === adminAccount()?.email) return refuse(taken, 409);
  const code = newRecoveryCode();
  const user = await db.createUser({
    first_name: old.first_name, last_name: old.last_name, phone_number: old.pNumber,
    address: old.address, email: old.e_mail,
    password: await hashSecret(password), keyword: await hashSecret(cleanCode(code)),
  });
  if (!user) return refuse(taken, 409);
  return page(view.recovery({ heading: 'Your account is ready!', code }));
});

post('/reset_password', async (ctx) => {
  const refuse = (error, status = 400) => page(view.login({ error, forgot: true }), status);
  const { e_mail, code, new_password = '' } = ctx.form;
  if (!e_mail || !code || !new_password) return refuse('Please fill in all fields.');
  if (new_password.length < 8 || new_password.length > 200) return refuse('Please choose a password of at least 8 characters.');
  if (!(await db.allow('reset', ctx.ip, 40, 60))) return refuse('Too many tries. Please try again in an hour.', 429);
  const user = await db.getUserByEmail(line(e_mail, 100));
  if (!(await checkSecret(cleanCode(code), user?.keyword))) return refuse('That email and recovery code do not match.', 401);
  const fresh = newRecoveryCode();
  // A new version number signs out every device that was logged in.
  await db.updateUser(user.id, {
    password: await hashSecret(new_password), keyword: await hashSecret(cleanCode(fresh)), version: user.version + 1,
  });
  return page(view.recovery({ heading: 'Password reset successful.', code: fresh }));
});

get('/logout', async (ctx) => {
  if (ctx.secret) await db.endSession(ctx.secret);
  return go('/', cookie(ctx, '', 0));
});

get('/customerprofile', async ({ me, url }) =>
  page(view.profile({ me, orders: await db.ordersFor(me.id), saved: url.searchParams.has('success') })), 'user');

post('/update_profile', async ({ me, form }) => {
  const fields = {
    first_name: line(form.first_name, 50), last_name: line(form.last_name, 50),
    address: line(form.address, 300), phone_number: line(form.phone, 15), email: line(form.email, 100),
  };
  const refuse = async (error, status) => page(view.profile({ me, orders: await db.ordersFor(me.id), error }), status);
  if (Object.values(fields).some((v) => !v)) return refuse('Please fill in every field.', 400);
  if (!isEmail(fields.email)) return refuse('Invalid email format.', 400);
  const blocked = fields.email.toLowerCase() === adminAccount()?.email;
  if (blocked || !(await db.updateUser(me.id, fields))) return refuse('That email is already registered.', 409);
  return go('/customerprofile?success=1');
}, 'user');

/* ---------- cart ---------- */
post('/add_to_cart', async ({ me, form, secret, wantsJson }) => {
  const no = (message, status) => (wantsJson ? json({ success: false, message }, status) : problem('Cart', message, status));
  if (!me) return no('Not logged in', 401);
  if (me.role === 'admin') return no('Admin accounts cannot order', 400);
  const id = Number(form.item_id);
  const quantity = Number(form.quantity);
  if (!Number.isInteger(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) return no('Invalid item or quantity', 400);
  if (!(await db.getMenu()).some((i) => i.id === id)) return no('Item not found', 400);
  const session = await db.editSession(secret, (s) => {
    s.cart[id] = Math.min((s.cart[id] ?? 0) + quantity, MAX_QUANTITY);
    return s;
  });
  return wantsJson ? json({ success: true, cart_count: cartCount(session?.cart) }) : go('/cart');
});

get('/cart_count', ({ session }) => json({ count: cartCount(session?.cart) }));

get('/cart', async ({ session }) => page(view.cart(await cartLines(session.cart))), 'user');

post('/update_cart', async ({ form, secret }) => {
  const id = Number(form.item_id);
  await db.editSession(secret, (s) => {
    if (!s.cart[id]) return undefined;
    if (form.action === 'increase') s.cart[id] = Math.min(s.cart[id] + 1, MAX_QUANTITY);
    else if (form.action === 'decrease') s.cart[id] -= 1;
    else if (form.action === 'remove') s.cart[id] = 0;
    else return undefined;
    if (s.cart[id] < 1) delete s.cart[id];
    return s;
  });
  return go('/cart');
}, 'user');

/* ---------- demo checkout: records an order, takes no money ---------- */
get('/payment_gateway', async ({ session }) => {
  const { items, total } = await cartLines(session.cart);
  return items.length ? page(view.gateway({ total, banks: BANKS })) : go('/cart');
}, 'user');

post('/payment_gateway', async (ctx) => {
  const method = ctx.form.payment_method;
  if (!METHODS.includes(method)) return go('/payment_gateway');
  if (method === 'Cash On Delivery') return placeOrder(ctx, method);
  const bank = BANKS.includes(ctx.form.bank) ? ctx.form.bank : BANKS[0];
  await db.editSession(ctx.secret, (s) => ({ ...s, pay: { bank, method } }));
  return go(method === 'Credit Card' ? '/Card_Method' : '/Bank_Payment_Gateway');
}, 'user');

for (const [path, method] of [['/Card_Method', 'Credit Card'], ['/Bank_Payment_Gateway', 'Online Payment']]) {
  get(path, async ({ me, session }) => {
    const { items, total } = await cartLines(session.cart);
    if (!items.length || session.pay?.method !== method) return go('/payment_gateway');
    return page(view.pay({ me, card: method === 'Credit Card', bank: session.pay.bank, total }));
  }, 'user');
  post(path, (ctx) => (ctx.session.pay?.method === method ? placeOrder(ctx, method) : go('/payment_gateway')), 'user');
}

async function placeOrder({ me, secret }, method) {
  if (!(await db.allow('order', me.id, 40, 60))) return problem('Too many orders', 'Please wait a while before ordering again.', 429);
  // Empty the cart first: if the button is pressed twice, only one press finds it full.
  let cart = null;
  await db.editSession(secret, (s) => {
    cart = null;
    if (!cartCount(s.cart)) return undefined;
    cart = s.cart;
    return { ...s, cart: {}, pay: null };
  });
  if (!cart) return go('/payment_success');
  const { items } = await cartLines(cart);
  if (!items.length) return go('/cart');
  try {
    const invoice = await db.addOrder(me, items, method);
    await db.editSession(secret, (s) => ({ ...s, invoice }));
  } catch (err) {
    await db.editSession(secret, (s) => ({ ...s, cart: { ...cart, ...s.cart } }));
    throw err;
  }
  return go('/payment_success');
}

get('/payment_success', ({ session }) =>
  (session.invoice ? page(view.success({ invoice: session.invoice })) : go('/')), 'user');

get('/trackorder', async ({ me }) => {
  const [order] = me && me.role !== 'admin' ? await db.ordersFor(me.id, 1) : [];
  return page(view.track({ me, order }));
});

/* ---------- admin ---------- */
const isDate = (v) => /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
get('/adminprofile', async ({ me, url }) => {
  const ask = (name) => url.searchParams.get(name) ?? '';
  const filters = {
    start_date: isDate(ask('start_date')) ? ask('start_date') : '',
    end_date: isDate(ask('end_date')) ? ask('end_date') : '',
    feedback_email: line(ask('feedback_email'), 100),
  };
  const midnight = (day, plus = 0) => new Date(Date.parse(`${day}T00:00:00+08:00`) + plus).toISOString();
  const [purchases, feedback] = await Promise.all([
    db.allOrders({
      from: filters.start_date && midnight(filters.start_date),
      to: filters.end_date && midnight(filters.end_date, 86400e3), // the end day counts in full
    }),
    db.allFeedback(),
  ]);
  const wanted = filters.feedback_email.toLowerCase();
  return page(view.adminProfile({ me, purchases, filters, feedback: feedback.filter((f) => !wanted || f.email === wanted) }));
}, 'admin');

post('/delete_feedback', async ({ form }) => {
  const id = String(form.feedback_id ?? '');
  if (/^[\dT:.Z-]+_[0-9a-f]+$/.test(id)) await db.deleteFeedback(id);
  return go('/adminprofile');
}, 'admin');

async function adminMenuPage(extra = {}, status = 200) {
  const items = (await db.getMenu()).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  return page(view.adminMenu({ categories: byCategory(items), ...extra }), status);
}
const NOTICES = { add: 'Item added.', update: 'Item updated.', delete: 'Item deleted.' };
get('/admin_menu', ({ url }) => adminMenuPage({ notice: NOTICES[url.searchParams.get('done')] }), 'admin');

post('/admin_menu', async ({ form }) => {
  const id = Number(form.id);
  if (form.action === 'delete') {
    await db.editMenu((menu) => { menu.items = menu.items.filter((i) => i.id !== id); });
    return go('/admin_menu?done=delete');
  }
  if (!['add', 'update'].includes(form.action)) return go('/admin_menu');
  const adding = form.action === 'add';
  const name = line(form.name, 100);
  const category = line(form.category, 60);
  const image = line(form.image, 100);
  const price = Math.round(Number(form.price) * 100) / 100;
  if (!name || (adding && !category)) return adminMenuPage({ error: 'Please fill in every field.' }, 400);
  if (form.price === '' || !(price >= 0 && price <= 9999)) return adminMenuPage({ error: 'Please enter a price between 0 and 9999.' }, 400);
  if (!/^\w[\w.-]*\.(jpe?g|png|webp|gif|svg)$/i.test(image)) return adminMenuPage({ error: 'Please enter an image filename, like asian1.jpg.' }, 400);
  await db.editMenu((menu) => {
    if (adding) menu.items.push({ id: menu.next_id++, name, price, category, image });
    else Object.assign(menu.items.find((i) => i.id === id) ?? {}, { name, price, image });
  });
  return go(`/admin_menu?done=${form.action}`);
}, 'admin');

/* ---------- entry point ---------- */
// Old addresses such as /menu_cart.php and /index.html keep working.
const cleanPath = (path) => {
  const name = path.toLowerCase().replace(/\.(php|html)$/, '').replace(/(.)\/+$/, '$1');
  return name === '/index' ? '/' : name;
};

export async function handle(request, context = {}) {
  try {
    const url = new URL(request.url);
    const method = request.method === 'HEAD' ? 'GET' : request.method;
    const route = routes[`${method} ${cleanPath(url.pathname)}`];
    if (!route) return problem('Page not found', 'There is nothing at this address.', 404);

    const ctx = { url, ip: context.ip ?? 'local', secret: readCookie(request), form: {} };
    ctx.wantsJson = (request.headers.get('accept') ?? '').includes('application/json');
    if (method === 'POST') {
      // Forms may only be sent from this site's own pages.
      if (request.headers.get('origin') !== url.origin) return problem('Not allowed', 'Please send the form from this site.', 400);
      if (Number(request.headers.get('content-length') ?? 0) > 20000) return problem('Too long', 'That is too much text.', 413);
      ctx.form = Object.fromEntries(new URLSearchParams(await request.text()));
    }
    if (ctx.secret) Object.assign(ctx, await whoIs(ctx.secret));
    if (route.need === 'user' && ctx.me?.role !== 'customer') return go(ctx.me ? '/adminprofile' : '/login');
    if (route.need === 'admin' && ctx.me?.role !== 'admin') return go(ctx.me ? '/customerprofile' : '/login');
    return await route.run(ctx);
  } catch (err) {
    console.error(err);
    return problem('Something went wrong', 'Please try again in a moment.', 500);
  }
}
