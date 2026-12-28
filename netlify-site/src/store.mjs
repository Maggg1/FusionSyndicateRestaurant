// Data layer. The original site used five MySQL tables; here each table is a
// group of keys in one Netlify Blobs store (included with Netlify, no server).
//
//   users      -> user/<id>            + email/<hash> pointing at the id
//   menu_items -> menu                 (one document holding every item)
//   purchases  -> order/<user>/<time>_<invoice>
//   feedback   -> feedback/<time>_<random>
//   PHP session-> session/<hash of the cookie>
import { getStore } from '@netlify/blobs';
import { createHash, randomBytes } from 'node:crypto';
import { MENU_SEED } from './menu-seed.mjs';

const db = () => getStore({ name: 'fusion-syndicate', consistency: 'strong' });

export const sha = (value) => createHash('sha256').update(String(value)).digest('hex');
export const token = (bytes = 24) => randomBytes(bytes).toString('hex');
const normEmail = (email) => String(email).trim().toLowerCase();

const read = (key) => db().get(key, { type: 'json' });

// Read, change and write back only if nobody else wrote in between.
// `change` returns the new value, or undefined to leave the record alone.
async function edit(key, change, fallback = null) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const found = await db().getWithMetadata(key, { type: 'json' });
    const next = change(found ? found.data : structuredClone(fallback));
    if (next === undefined) return undefined;
    const guard = found ? { onlyIfMatch: found.etag } : { onlyIfNew: true };
    const { modified } = await db().setJSON(key, next, guard);
    if (modified) return next;
    await new Promise((r) => setTimeout(r, 15 + Math.random() * 60 * (attempt + 1)));
  }
  throw new Error(`Too many simultaneous changes to ${key.split('/')[0]}`);
}

async function readMany(keys) {
  const out = [];
  for (let i = 0; i < keys.length; i += 25) {
    out.push(...(await Promise.all(keys.slice(i, i + 25).map(read))));
  }
  return out.filter(Boolean);
}

const listKeys = async (prefix) => (await db().list({ prefix })).blobs.map((b) => b.key);

/* ---------- users ---------- */
export const getUser = (id) => read(`user/${id}`);

export async function getUserByEmail(email) {
  const link = await read(`email/${sha(normEmail(email))}`);
  if (!link) return null;
  const user = await getUser(link.id);
  // A half-finished email change must never log someone into another account.
  return user && user.email === normEmail(email) ? user : null;
}

export async function createUser(fields) {
  const id = token(12);
  const email = normEmail(fields.email);
  const { modified } = await db().setJSON(`email/${sha(email)}`, { id }, { onlyIfNew: true });
  if (!modified) return null;
  const user = { ...fields, email, id, version: 1, created_at: new Date().toISOString() };
  try {
    await db().setJSON(`user/${id}`, user);
  } catch (err) {
    await db().delete(`email/${sha(email)}`);
    throw err;
  }
  return user;
}

// Returns the new user, or null when the new email belongs to somebody else.
export async function updateUser(id, fields) {
  const current = await getUser(id);
  const email = fields.email === undefined ? current.email : normEmail(fields.email);
  const moved = email !== current.email;
  if (moved) {
    const { modified } = await db().setJSON(`email/${sha(email)}`, { id }, { onlyIfNew: true });
    if (!modified) return null;
  }
  const next = await edit(`user/${id}`, (user) => ({ ...user, ...fields, email }));
  if (moved) await db().delete(`email/${sha(current.email)}`);
  return next;
}

/* ---------- menu ---------- */
export async function getMenu() {
  return (await read('menu'))?.items ?? structuredClone(MENU_SEED.items);
}

export const editMenu = (change) =>
  edit('menu', (menu) => { change(menu); return menu; }, MENU_SEED);

/* ---------- purchases ---------- */
// Same shape as PHP's uniqid(): 8 hex digits of seconds, 5 of microseconds.
export function invoiceNumber(now = Date.now()) {
  const micros = (now % 1000) * 1000 + Math.floor(Math.random() * 1000);
  return Math.floor(now / 1000).toString(16) + micros.toString(16).padStart(5, '0');
}

export async function addOrder(user, items, paymentMethod) {
  let first = 0;
  await edit('counter', (c) => { first = c.next; return { next: c.next + items.length }; }, { next: 1 });
  const now = new Date();
  const invoice = invoiceNumber(now.getTime());
  const order = {
    user_id: user.id,
    invoice_number: invoice,
    payment_method: paymentMethod,
    purchase_date: now.toISOString(),
    items: items.map((item, i) => ({ id: first + i, item_name: item.name, price: item.price, quantity: item.quantity })),
  };
  await db().setJSON(`order/${user.id}/${now.toISOString()}_${invoice}`, order, { onlyIfNew: true });
  return invoice;
}

export async function ordersFor(userId, limit = 100) {
  const keys = (await listKeys(`order/${userId}/`)).sort().reverse().slice(0, limit);
  return readMany(keys);
}

// Everybody's orders, newest `limit` of them. `from` and `to` are ISO times.
export async function allOrders({ from = '', to = '', limit = 200 } = {}) {
  const dated = (await listKeys('order/'))
    .map((key) => ({ key, at: key.split('/')[2] }))
    .filter(({ at }) => (!from || at >= from) && (!to || at < to))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  const orders = await readMany(dated.slice(0, limit).map((d) => d.key));
  const users = await readMany([...new Set(orders.map((o) => `user/${o.user_id}`))]);
  const names = new Map(users.map((u) => [u.id, `${u.first_name} ${u.last_name}`]));
  return { total: dated.length, orders: orders.map((o) => ({ ...o, name: names.get(o.user_id) ?? 'Unknown' })) };
}

/* ---------- feedback ---------- */
export const addFeedback = (entry) => {
  const at = new Date().toISOString();
  const id = `${at}_${token(4)}`;
  return db().setJSON(`feedback/${id}`, { ...entry, id, created_at: at });
};
export const allFeedback = async (limit = 200) =>
  readMany((await listKeys('feedback/')).sort().reverse().slice(0, limit));
export const deleteFeedback = (id) => db().delete(`feedback/${id}`);

/* ---------- sessions ---------- */
export const SESSION_HOURS = 12;
export async function createSession(data) {
  const secret = token(32);
  await db().setJSON(`session/${sha(secret)}`, { ...data, cart: {}, expires: Date.now() + SESSION_HOURS * 3600e3 });
  return secret;
}
export async function getSession(secret) {
  if (!/^[0-9a-f]{64}$/.test(secret ?? '')) return null;
  const session = await read(`session/${sha(secret)}`);
  if (!session) return null;
  if (session.expires < Date.now()) { await endSession(secret); return null; }
  return session;
}
export const editSession = (secret, change) =>
  edit(`session/${sha(secret)}`, (s) => (s ? change(s) : undefined));
export const endSession = (secret) => db().delete(`session/${sha(secret)}`);

/* ---------- attempt limits ---------- */
// Counts an attempt and says whether it is still within the limit.
export async function allow(kind, who, max, minutes) {
  let ok = true;
  await edit(`limit/${kind}/${sha(who)}`, (l) => {
    const now = Date.now();
    if (!l || l.until < now) l = { count: 0, until: now + minutes * 60e3 };
    ok = l.count < max;
    return ok ? { ...l, count: l.count + 1 } : undefined;
  });
  return ok;
}
