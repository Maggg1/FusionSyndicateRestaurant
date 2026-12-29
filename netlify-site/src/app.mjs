import * as db from './store.mjs';
import * as view from './views.mjs';
import { localDate } from './html.mjs';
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
    "form-action 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'",
};
const page = (body, status = 200, extra = {}) =>
  new Response(String(body), { status, headers: { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8', ...extra } });
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...HEADERS, 'Content-Type': 'application/json', ...extra } });
const go = (to, extra = {}) => new Response(null, { status: 303, headers: { ...HEADERS, Location: to, ...extra } });
// Pages that are the same for everybody who has no session cookie. Netlify keeps
// that one version close to visitors until the next deploy. Anybody with the
// cookie never gets it, and what is made for them is never kept.
const forAll = (ctx, answer) => {
  answer.headers.set('Netlify-Vary', `query,cookie=${COOKIE}`);
  if (!ctx.secret && !ctx.url.search) answer.headers.set('Netlify-CDN-Cache-Control', 'public, durable, max-age=31536000');
  return answer;
};
const problem = (title, text, status, ctx) => page(view.message({ title, text, at: ctx && at(ctx) }), status);

function cookie(ctx, value, seconds) {
  const secure = ctx.url.protocol === 'https:' ? '; Secure' : '';
  return { 'Set-Cookie': `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}` };
}
const readCookie = (request) =>
  (request.headers.get('cookie') ?? '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1];

// Who is looking and what they have in their order, for the top of each page.
const at = (ctx, here) => ({ me: ctx.me, count: cartCount(ctx.session?.cart), here });

// Tidy one line of typed text and cap its length.
const line = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
const isEmail = (value) => /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(value);

/* ---------- who is asking ---------- */
async function whoIs(secret) {
  const session = await db.getSession(secret);
  if (!session) return {};
  if (session.role === 'guest') return { session };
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
  // Dishes picked before logging in come along.
  const cart = data.role === 'customer' && ctx.session?.role === 'guest' ? ctx.session.cart : {};
  if (ctx.secret) await db.endSession(ctx.secret);
  return cookie(ctx, await db.createSession({ ...data, cart }), db.SESSION_HOURS * 3600);
};

/* ---------- menu and cart helpers ---------- */
const byCategory = (items) => {
  const groups = new Map();
  for (const item of items) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  return [...groups];
};
const cartCount = (cart = {}) => Object.values(cart).reduce((sum, n) => sum + n, 0);

// Prices always come from the menu, never from the visitor.
function priced(menu, cart = {}) {
  const wanted = menu.filter((item) => cart[item.id] > 0);
  const lines = wanted.filter((item) => !item.sold_out).map((item) => ({ ...item, quantity: cart[item.id] }));
  const cents = lines.reduce((sum, i) => sum + Math.round(i.price * 100) * i.quantity, 0);
  return { lines, total: cents / 100, count: lines.reduce((n, l) => n + l.quantity, 0), gone: wanted.filter((i) => i.sold_out).map((i) => i.name), goneIds: wanted.filter((i) => i.sold_out).map((i) => i.id) };
}
const cartLines = async (cart) => priced(await db.getMenu(), cart);

const SHELF = ['Asian Cuisine', 'Western Cuisine', 'Middle Eastern Cuisine', 'Limited Order', 'Dessert'];
const shelf = ([name]) => {
  const place = SHELF.indexOf(name);
  return name === 'Drinks' ? 99 : place < 0 ? 50 : place; // new kinds go before the drinks
};

/* ---------- pages ---------- */
const routes = {};
const get = (path, run, need) => { routes[`GET ${path.toLowerCase()}`] = { run, need }; };
const post = (path, run, need) => { routes[`POST ${path.toLowerCase()}`] = { run, need }; };

get('/', async (ctx) => {
  const { me, session } = ctx;
  const [dishes, last] = await Promise.all([db.getMenu(), me?.role === 'customer' ? db.ordersFor(me.id, 1) : []]);
  const shown = dishes.filter((d) => d.image && !d.sold_out);
  const plates = [...[4, 3, 13].map((id) => shown.find((d) => d.id === id)).filter(Boolean), ...shown.filter((d) => ![4, 3, 13].includes(d.id))].slice(0, 3);
  const rest = shown.filter((d) => !plates.includes(d));
  const special = (d) => (['Limited Order', 'Dessert'].includes(d.category) ? 0 : 1);
  const featured = rest.sort((a, b) => special(a) - special(b)).slice(0, 4);
  return page(view.home({ at: at(ctx, '/'), plates, featured, cart: session?.cart ?? {}, last: last[0] }));
});

get('/menu_cart', async (ctx) => {
  const dishes = await db.getMenu();
  const cart = ctx.session?.cart ?? {};
  const categories = byCategory(dishes).sort((a, b) => shelf(a) - shelf(b));
  return page(view.menu({ at: at(ctx, '/menu_cart'), categories, cart, order: priced(dishes, cart) }));
});

get('/AboutUs', (ctx) => forAll(ctx, page(view.about({ at: at(ctx, '/AboutUs'), sent: ctx.url.searchParams.has('sent') }))));

post('/submit_feedback', async (ctx) => {
  const { me, form } = ctx;
  const comment = String(form.comment ?? '').trim().slice(0, 1000);
  const refuse = (error, status) => page(view.about({ at: at(ctx, '/AboutUs'), error }), status);
  if (!comment) return refuse('Please write a message first.', 400);
  if (!(await db.allow('feedback', me.id, 10, 60))) return refuse('That is a lot of messages. Please try again later.', 429);
  await db.addFeedback({ customer_id: me.id, name: me.first_name, email: me.email, comment });
  return go('/AboutUs?sent=1#contact');
}, 'user');

/* ---------- accounts ---------- */
const afterLogin = (ctx) => (cartCount(ctx.session?.cart) ? '/cart' : '/customerprofile');

get('/login', (ctx) => {
  if (ctx.me) return go(ctx.me.role === 'admin' ? '/adminprofile' : '/customerprofile');
  return forAll(ctx, page(view.login({ at: at(ctx, '/login'), forgot: ctx.url.searchParams.has('forgot') })));
});

post('/login', async (ctx) => {
  const email = line(ctx.form.e_mail, 100).toLowerCase();
  const password = String(ctx.form.password ?? '').slice(0, 200);
  const refuse = (error, status) => page(view.login({ at: at(ctx, '/login'), error, email }), status);
  if (!email || !password) return refuse('Please type your email and password.', 400);
  if (!(await db.allow('login', ctx.ip, 60, 15))) return refuse('Too many tries. Please wait 15 minutes.', 429);

  const admin = adminAccount();
  if (admin && email === admin.email) {
    if (!sameText(password, admin.password)) return refuse('Wrong email or password.', 401);
    return go('/adminprofile', await startSession(ctx, { role: 'admin', stamp: admin.stamp }));
  }
  const user = await db.getUserByEmail(email);
  if (!(await checkSecret(password, user?.password))) return refuse('Wrong email or password.', 401);
  return go(afterLogin(ctx), await startSession(ctx, { role: 'customer', user_id: user.id, version: user.version }));
});

get('/signup', (ctx) => forAll(ctx, page(view.signup({ at: at(ctx, '/login') }))));

post('/signup', async (ctx) => {
  const { form } = ctx;
  const old = { name: line(form.name, 80), pNumber: line(form.pNumber, 15), e_mail: line(form.e_mail, 100) };
  const refuse = (error, status = 400) => page(view.signup({ at: at(ctx, '/login'), error, old }), status);
  const password = String(form.password ?? '');
  if (Object.values(old).some((v) => !v)) return refuse('Please fill in every box.');
  if (!isEmail(old.e_mail)) return refuse('That email doesn’t look right. Please check it.');
  if (password.length < 8 || password.length > 200) return refuse('Please choose a password of at least 8 characters.');
  if (!(await db.allow('signup', ctx.ip, 40, 60))) return refuse('Too many sign-ups from here. Please try again later.', 429);

  const taken = 'This email already has an account. Try logging in.';
  if (old.e_mail.toLowerCase() === adminAccount()?.email) return refuse(taken, 409);
  const code = newRecoveryCode();
  const user = await db.createUser({
    first_name: old.name, last_name: '', phone_number: old.pNumber, address: '', email: old.e_mail,
    password: await hashSecret(password), keyword: await hashSecret(cleanCode(code)),
  });
  if (!user) return refuse(taken, 409);
  const signedIn = await startSession(ctx, { role: 'customer', user_id: user.id, version: user.version });
  return page(view.recovery({ at: { ...at(ctx), me: { ...user, role: 'customer' } }, heading: 'You’re in', code }), 200, signedIn);
});

post('/reset_password', async (ctx) => {
  const refuse = (error, status = 400) => page(view.login({ at: at(ctx, '/login'), error, forgot: true }), status);
  const { reset_mail, code, new_password = '' } = ctx.form;
  if (!reset_mail || !code || !new_password) return refuse('Please fill in every box.');
  if (new_password.length < 8 || new_password.length > 200) return refuse('Please choose a password of at least 8 characters.');
  if (!(await db.allow('reset', ctx.ip, 40, 60))) return refuse('Too many tries. Please try again in an hour.', 429);
  const user = await db.getUserByEmail(line(reset_mail, 100));
  if (!(await checkSecret(cleanCode(code), user?.keyword))) return refuse('That email and recovery code do not match.', 401);
  const fresh = newRecoveryCode();
  // A new version number signs out every device that was logged in.
  await db.updateUser(user.id, {
    password: await hashSecret(new_password), keyword: await hashSecret(cleanCode(fresh)), version: user.version + 1,
  });
  return page(view.recovery({ at: { ...at(ctx), me: undefined }, heading: 'New password set', code: fresh }));
});

get('/logout', async (ctx) => {
  if (ctx.secret) await db.endSession(ctx.secret);
  return go('/', cookie(ctx, '', 0));
});

get('/customerprofile', async (ctx) =>
  page(view.profile({ at: at(ctx, '/customerprofile'), orders: await db.ordersFor(ctx.me.id), saved: ctx.url.searchParams.has('success') })), 'user');

post('/update_profile', async (ctx) => {
  const { me, form } = ctx;
  const fields = {
    first_name: line(form.name, 80), last_name: '',
    phone_number: line(form.phone, 15), email: line(form.email, 100), address: line(form.address, 300),
  };
  const refuse = async (error, status) => page(view.profile({ at: at(ctx, '/customerprofile'), orders: await db.ordersFor(me.id), error }), status);
  if (!fields.first_name || !fields.phone_number || !fields.email) return refuse('Please fill in your name, phone and email.', 400);
  if (!isEmail(fields.email)) return refuse('That email doesn’t look right. Please check it.', 400);
  const blocked = fields.email.toLowerCase() === adminAccount()?.email;
  if (blocked || !(await db.updateUser(me.id, fields))) return refuse('Another account already uses that email.', 409);
  return go('/customerprofile?success=1');
}, 'user');

/* ---------- cart ---------- */
// Changes the cart, starting a guest session on the first dish. Returns the
// session as saved and any cookie the answer has to carry.
async function changeCart(ctx, change) {
  if (ctx.session) return { session: await db.editSession(ctx.secret, (s) => { change(s.cart); return s; }), extra: {} };
  if (!(await db.allow('guest', ctx.ip, 60, 60))) return { session: null, extra: {} };
  const cart = {};
  change(cart);
  const data = { role: 'guest', cart };
  return { session: data, extra: cookie(ctx, await db.createSession(data), db.SESSION_HOURS * 3600) };
}
const BACK = ['/', '/menu_cart', '/cart'];

post('/add_to_cart', async (ctx) => {
  const { me, form, wantsJson } = ctx;
  const no = (message, status) => (wantsJson ? json({ success: false, message }, status) : problem('Something’s off', message, status, ctx));
  if (me?.role === 'admin') return no('Admin accounts cannot order', 400);
  const id = Number(form.item_id);
  const quantity = Number(form.quantity);
  if (!Number.isInteger(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) return no('Invalid item or quantity', 400);
  const dish = (await db.getMenu()).find((i) => i.id === id);
  if (!dish) return no('Item not found', 400);
  if (dish.sold_out) return no('That dish is sold out', 400);
  const { session, extra } = await changeCart(ctx, (cart) => { cart[id] = Math.min((cart[id] ?? 0) + quantity, MAX_QUANTITY); });
  if (!session) return no('Please try again later', 429);
  return wantsJson ? json({ success: true, cart_count: cartCount(session.cart) }, 200, extra) : go('/cart', extra);
});

get('/cart_count', ({ session }) => json({ count: cartCount(session?.cart) }));

async function cartPage(ctx, extra = {}, status = 200) {
  const cart = ctx.session?.cart ?? {};
  const { gone, ...order } = await cartLines(cart);
  // Say once that a dish sold out, and take it off the order. Fetching the page
  // ahead of a press must not use that up, so it gets nothing.
  if (gone.length && ctx.ahead) return new Response(null, { status: 204, headers: HEADERS });
  if (gone.length) await db.editSession(ctx.secret, (s) => { for (const id of order.goneIds) delete s.cart[id]; return s; });
  return page(view.cart({ at: { ...at(ctx, '/cart'), count: order.count }, order, gone, cart, banks: BANKS, ...extra }), status);
}
get('/cart', async (ctx) => (ctx.me?.role === 'admin' ? go('/adminprofile') : forAll(ctx, await cartPage(ctx))));

// The plus and minus buttons. With the script, the changed page comes straight
// back and the script swaps in the parts that differ.
post('/update_cart', async (ctx) => {
  const { me, form } = ctx;
  const back = BACK.includes(form.back) ? form.back : '/cart';
  const id = Number(form.item_id);
  if (me?.role === 'admin') return problem('This is the admin account', 'Log out and order as a customer to try it.', 400, ctx);
  const dish = (await db.getMenu()).find((i) => i.id === id);
  const { session, extra } = await changeCart(ctx, (cart) => {
    if (form.action === 'increase' && dish && !dish.sold_out) cart[id] = Math.min((cart[id] ?? 0) + 1, MAX_QUANTITY);
    else if (form.action === 'decrease' && cart[id]) cart[id] -= 1;
    else if (form.action === 'remove') cart[id] = 0;
    if (!cart[id]) delete cart[id];
  });
  if (!session) return problem('Too many orders from here', 'Please try again in an hour.', 429, ctx);
  if (!ctx.live) return go(back === '/cart' ? back : `${back}#d${id}`, extra);
  const answer = await routes[`GET ${back}`].run({ ...ctx, session });
  for (const [name, value] of Object.entries(extra)) answer.headers.set(name, value);
  return answer;
});

post('/order_again', async (ctx) => {
  const order = /^[0-9a-f]{8,20}$/.test(ctx.form.invoice ?? '') && await db.findOrder(ctx.me.id, ctx.form.invoice);
  if (!order) return go('/menu_cart');
  const dishes = await db.getMenu();
  await changeCart(ctx, (cart) => {
    for (const line of order.items) {
      const dish = dishes.find((d) => (line.dish_id ? d.id === line.dish_id : d.name === line.item_name));
      if (dish && !dish.sold_out) cart[dish.id] = Math.min((cart[dish.id] ?? 0) + line.quantity, MAX_QUANTITY);
    }
  });
  return go('/cart');
}, 'user');

/* ---------- demo checkout: records an order, takes no money ---------- */
get('/payment_gateway', () => go('/cart'));

post('/payment_gateway', async (ctx) => {
  const method = ctx.form.payment_method;
  const details = { address: line(ctx.form.address, 300), note: line(ctx.form.note, 150) };
  const refuse = (error) => cartPage(ctx, { error, old: { ...details, method } }, 400);
  if (!METHODS.includes(method)) return refuse('Please choose how you’d like to pay.');
  if (!details.address) return refuse('Please add an address, so the rider can find you.');
  if (method === 'Cash On Delivery') return placeOrder(ctx, method, details);
  const bank = BANKS.includes(ctx.form.bank) ? ctx.form.bank : BANKS[0];
  await db.editSession(ctx.secret, (s) => ({ ...s, pay: { bank, method, details } }));
  return go(method === 'Credit Card' ? '/Card_Method' : '/Bank_Payment_Gateway');
}, 'user');

for (const [path, method] of [['/Card_Method', 'Credit Card'], ['/Bank_Payment_Gateway', 'Online Payment']]) {
  get(path, async (ctx) => {
    const { lines, total } = await cartLines(ctx.session.cart);
    if (!lines.length || ctx.session.pay?.method !== method) return go('/cart');
    return page(view.pay({ at: at(ctx), card: method === 'Credit Card', bank: ctx.session.pay.bank, total }));
  }, 'user');
  post(path, (ctx) => {
    const { pay } = ctx.session;
    return pay?.method === method ? placeOrder(ctx, method, pay.details) : go('/trackorder');
  }, 'user');
}

async function placeOrder(ctx, method, details) {
  const { me, secret } = ctx;
  if (!(await db.allow('order', me.id, 40, 60))) return problem('Too many orders', 'Please wait a while before ordering again.', 429, ctx);
  // Empty the cart first: if the button is pressed twice, only one press finds it full.
  let cart = null;
  await db.editSession(secret, (s) => {
    cart = null;
    if (!cartCount(s.cart)) return undefined;
    cart = s.cart;
    return { ...s, cart: {}, pay: null };
  });
  if (!cart) return go('/trackorder?new=1');
  const giveBack = () => db.editSession(secret, (s) => ({ ...s, cart: { ...cart, ...s.cart } }));
  const { lines } = await cartLines(cart);
  if (!lines.length) { await giveBack(); return go('/cart'); }
  try {
    await db.addOrder(me, lines, method, details);
  } catch (err) {
    await giveBack();
    throw err;
  }
  // Remember the address for next time. The order is already in, so a failure here is harmless.
  if (details.address !== me.address) await db.updateUser(me.id, { address: details.address }).catch(console.error);
  return go('/trackorder?new=1');
}

get('/payment_success', () => go('/trackorder'));

get('/trackorder', async (ctx) => {
  const { me, url } = ctx;
  const invoice = url.searchParams.get('order') ?? '';
  let order;
  if (me?.role === 'customer') order = /^[0-9a-f]{8,20}$/.test(invoice) ? await db.findOrder(me.id, invoice) : (await db.ordersFor(me.id, 1))[0];
  return page(view.track({ at: at(ctx), order, fresh: url.searchParams.has('new') }));
});

/* ---------- admin ---------- */
const isDate = (v) => /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
get('/adminprofile', async (ctx) => {
  const ask = (name) => ctx.url.searchParams.get(name) ?? '';
  const filters = {
    start_date: isDate(ask('start_date')) ? ask('start_date') : '',
    end_date: isDate(ask('end_date')) ? ask('end_date') : '',
    feedback_email: line(ask('feedback_email'), 100),
  };
  const midnight = (day, plus = 0) => new Date(Date.parse(`${day}T00:00:00+08:00`) + plus).toISOString();
  const dated = filters.start_date || filters.end_date;
  const [newest, chosen, feedback] = await Promise.all([
    db.allOrders(),
    dated && db.allOrders({
      from: filters.start_date && midnight(filters.start_date),
      to: filters.end_date && midnight(filters.end_date, 86400e3), // the end day counts in full
    }),
    db.allFeedback(),
  ]);
  const done = (o) => o.status === 'delivered';
  const day = localDate(new Date().toISOString());
  const todays = newest.orders.filter((o) => localDate(o.purchase_date) === day);
  const cents = todays.flatMap((o) => o.items).reduce((sum, i) => sum + Math.round(i.price * 100) * i.quantity, 0);
  const listed = chosen || newest;
  const wanted = filters.feedback_email.toLowerCase();
  return page(view.adminProfile({
    at: at(ctx, '/adminprofile'), filters,
    open: newest.orders.filter((o) => !done(o)).reverse(), // oldest first, the one to cook next
    past: listed.orders.filter(done), total: { all: listed.total, shown: listed.orders.length },
    today: { orders: todays.length, sales: cents / 100 },
    feedback: feedback.filter((f) => !wanted || f.email === wanted),
  }));
}, 'admin');

post('/admin_order', async ({ form }) => {
  if (/^[0-9a-f]{24}\/[\dT:.Z-]+_[0-9a-f]{8,20}$/.test(form.key ?? '')) await db.moveOrder(form.key, form.to);
  return go('/adminprofile');
}, 'admin');

post('/delete_feedback', async ({ form }) => {
  const id = String(form.feedback_id ?? '');
  if (/^[\dT:.Z-]+_[0-9a-f]+$/.test(id)) await db.deleteFeedback(id);
  return go('/adminprofile');
}, 'admin');

const NOTICES = { add: 'Dish added.', update: 'Saved.', delete: 'Dish deleted.', sold_out: 'Marked as sold out.', back: 'Back on the menu.' };
async function dishPage(ctx, dish, error) {
  const categories = [...new Set((await db.getMenu()).map((i) => i.category))];
  return page(view.adminDish({ at: at(ctx, '/admin_menu'), dish, categories, error }), error ? 400 : 200);
}
get('/admin_menu', async (ctx) => {
  const dishes = await db.getMenu();
  const edit = ctx.url.searchParams.get('edit');
  const dish = edit === 'new' ? {} : dishes.find((i) => String(i.id) === edit);
  if (dish) return dishPage(ctx, dish);
  const categories = byCategory(dishes).sort((a, b) => shelf(a) - shelf(b));
  return page(view.adminMenu({ at: at(ctx, '/admin_menu'), categories, notice: NOTICES[ctx.url.searchParams.get('done')] }));
}, 'admin');

post('/admin_menu', async (ctx) => {
  const { form } = ctx;
  const id = Number(form.id);
  const { action } = form;
  if (!Object.hasOwn(NOTICES, action)) return go('/admin_menu');
  if (action === 'delete') {
    await db.editMenu((menu) => { menu.items = menu.items.filter((i) => i.id !== id); });
  } else if (action === 'sold_out' || action === 'back') {
    await db.editMenu((menu) => { const dish = menu.items.find((i) => i.id === id); if (dish) dish.sold_out = action === 'sold_out'; });
  } else {
    const adding = action === 'add';
    const dish = { name: line(form.name, 100), category: line(form.category, 60), about: line(form.about, 120), image: line(form.image, 100) };
    const price = Math.round(Number(form.price) * 100) / 100;
    const refuse = (error) => dishPage(ctx, { ...dish, price: form.price, id: adding ? undefined : id }, error);
    if (!dish.name || !dish.category) return refuse('Please fill in the name and the kind of food.');
    if (!form.price || !(price >= 0 && price <= 9999)) return refuse('Please enter a price between 0 and 9999.');
    if (dish.image && !/^\w[\w.-]*\.(jpe?g|png|webp|gif|svg)$/i.test(dish.image)) return refuse('Please choose one of the photos.');
    await db.editMenu((menu) => {
      if (adding) menu.items.push({ id: menu.next_id++, ...dish, price });
      else Object.assign(menu.items.find((i) => i.id === id) ?? {}, dish, { price });
    });
  }
  return go(`/admin_menu?done=${action}`);
}, 'admin');

// A photo from the admin's phone or computer. The script has already shrunk it.
const MAX_PHOTO = 2_000_000;
post('/admin_photo', async ({ request }) => {
  const bytes = await request.arrayBuffer();
  const head = new Uint8Array(bytes.slice(0, 3));
  if (bytes.byteLength > MAX_PHOTO || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return json({ message: 'That photo could not be used.' }, 400);
  return json({ image: await db.addPhoto(bytes) });
}, 'admin');

async function servePhoto(name) {
  const bytes = /^up_[0-9a-f]{16}\.jpg$/.test(name) && await db.getPhoto(name);
  if (!bytes) return new Response('Not found', { status: 404 });
  const forever = 'public, max-age=31536000, immutable';
  return new Response(bytes, { headers: { ...HEADERS, 'Content-Type': 'image/jpeg', 'Cache-Control': forever, 'Netlify-CDN-Cache-Control': forever } });
}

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
    if (method === 'GET' && url.pathname.startsWith('/photo/')) return await servePhoto(url.pathname.slice(7));
    const route = routes[`${method} ${cleanPath(url.pathname)}`];
    if (!route) return problem('Page not found', 'There’s nothing at this address.', 404);

    const ctx = { request, url, ip: context.ip ?? 'local', secret: readCookie(request), form: {} };
    ctx.wantsJson = (request.headers.get('accept') ?? '').includes('application/json');
    ctx.live = request.headers.get('x-live') === '1';
    ctx.ahead = request.headers.get('x-ahead') === '1';
    if (method === 'POST') {
      // Forms may only be sent from this site's own pages.
      if (request.headers.get('origin') !== url.origin) return problem('Not allowed', 'Please send the form from this site.', 400);
      const upload = request.headers.get('content-type') === 'image/jpeg';
      if (Number(request.headers.get('content-length') ?? 0) > (upload ? MAX_PHOTO : 20000)) return problem('Too long', 'That is too much to send at once.', 413);
      if (!upload) ctx.form = Object.fromEntries(new URLSearchParams(await request.text()));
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
