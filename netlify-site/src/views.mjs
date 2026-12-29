// The HTML of every page. `at` says who is looking: { me, count, here }.
import { html, money, when } from './html.mjs';
import { STAGES, orderKey } from './store.mjs';
import { PHOTOS } from './menu-seed.mjs';

const rm = (n) => `RM ${money(n)}`;
const photo = (name) => (name.startsWith('up_') ? `/photo/${name}` : `/img/menu/${name}`);
const short = (category) => category.replace(/ (Cuisine|Order)$/, '');
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const items = (n) => `${n} ${n === 1 ? 'item' : 'items'}`;
const fullName = (who) => `${who.first_name} ${who.last_name ?? ''}`.trim();

/* ---------- the frame around every page ---------- */
function header({ me, count = 0, here }) {
  const link = (href, label, cls = '') => html`<a href="${href}" class="${cls}"${here === href && html` aria-current="page"`}>${label}</a>`;
  const admin = me?.role === 'admin';
  return html`<header><div class="in">
  <a class="brand" href="/"><img src="/img/logo.png" alt="" width="64" height="64"><span>Fusion Syndicate</span></a>
  <nav aria-label="Main">
    ${link('/', 'Home', 'wide')}${link('/menu_cart', 'Menu')}
    ${admin
      ? html`${link('/adminprofile', 'Orders')}${link('/admin_menu', 'Edit menu')}`
      : html`${link('/AboutUs', 'About us', 'wide')}
    ${me ? link('/customerprofile', me.first_name, 'who') : link('/login', 'Log in')}
    <a href="/cart" data-live="count"${here === '/cart' && html` aria-current="page"`}><span class="wide">My order</span><span class="thin">Order</span>${count > 0 && html`<i>${count}</i>`}</a>`}
  </nav>
</div></header>`;
}

const footer = html`<div class="tiles"></div>
<footer><div class="in">
  <div><h2>Come by, or we’ll send it over</h2>
    <p class="links"><a href="/AboutUs">About us</a> <a href="/trackorder">Track an order</a></p>
    <p class="social"><a href="https://www.facebook.com/" target="_blank" rel="noopener"><img src="/img/fb.png" alt="Facebook"></a>
    <a href="https://www.instagram.com/" target="_blank" rel="noopener"><img src="/img/ig.jpg" alt="Instagram"></a>
    <a href="https://www.tiktok.com/" target="_blank" rel="noopener"><img src="/img/tt.png" alt="TikTok"></a></p></div>
  <p><b>SICC</b>456 SICC Road, Sabah<br><a href="tel:9876543210">987-654-3210</a></p>
  <p><b>Suria Sabah</b>789 Suria Avenue, Sabah<br><a href="tel:5678901234">567-890-1234</a></p>
  <p class="copy">&copy; 2024 Fusion Syndicate Online Ordering System</p>
</div></footer>`;

// Browsers keep the style and script for good, so change this when either file
// changes. The tests say what it should be.
const VERSION = '77e11f47';

const page = (title, at, body) => html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<link rel="icon" href="/img/logo.png">
<link rel="preload" href="/fonts/sansita-latin-900-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/atkinson-hyperlegible-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css?v=${VERSION}">
<script src="/js/site.js?v=${VERSION}" defer></script>
</head>
<body>
<p class="demo-note">Student project demo. No real food, orders or payments, so please use made-up details.</p>
${header(at)}
<main>${body}</main>
${footer}
</body>
</html>`;

const flash = (text, good = false) => text && html`<p class="flash ${good ? 'good' : 'bad'}" role="${good ? 'status' : 'alert'}">${text}</p>`;
const field = (label, name, value = '', extra = html`required`) => html`<label for="${name}">${label}</label>
<input id="${name}" name="${name}" value="${value}" ${extra}>`;
const passwordField = (label, name, kind) => html`<label for="${name}">${label}</label>
<span class="secret"><input id="${name}" name="${name}" type="password" autocomplete="${kind}-password" ${kind === 'new' && html`minlength="8" maxlength="200"`} required><button type="button" class="quiet" data-peek="${name}" hidden>Show</button></span>`;

/* ---------- dishes ---------- */
// "Add" until the dish is in the order, then minus, number, plus. It is an
// ordinary form, so it also works before (or without) the script.
const stepper = (dish, cart, back) => {
  const n = cart[dish.id] ?? 0;
  return html`<form class="step" method="post" action="/update_cart" data-live="step-${dish.id}" data-name="${dish.name}">
<input type="hidden" name="item_id" value="${dish.id}"><input type="hidden" name="back" value="${back}">
${dish.sold_out && !n ? html`<span class="gone">Sold out</span>` : html`${n > 0 && html`<button name="action" value="decrease" aria-label="Take away one ${dish.name}">&minus;</button><b>${n}</b>`}
<button name="action" value="increase" aria-label="Add ${n > 0 ? 'one more ' : ''}${dish.name}" ${dish.sold_out && html`disabled`}>${n > 0 ? '+' : html`<span>Add</span>`}</button>`}</form>`;
};
const picture = (dish) => dish.image && html`<img src="${photo(dish.image)}" alt="" width="120" height="120" loading="lazy">`;
const dishRow = (dish, cart, back) => html`<li class="dish${!dish.image && ' plain'}${dish.sold_out && ' off'}" id="d${dish.id}" data-key="${dish.id}">
  ${picture(dish)}<div><h3>${dish.name}</h3>${dish.about && html`<p>${dish.about}</p>`}</div>
  <div class="buy"><span class="price">${rm(dish.price)}</span>${stepper(dish, cart, back)}</div></li>`;

const againForm = (order, label = 'Order this again') => html`<form method="post" action="/order_again"><input type="hidden" name="invoice" value="${order.invoice_number}"><button class="go small">${label}</button></form>`;
const listOf = (order) => order.items.map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.item_name}` : i.item_name)).join(', ');
const totalOf = (order) => order.items.reduce((sum, i) => sum + Math.round(i.price * 100) * i.quantity, 0) / 100;

/* ---------- home, menu, about ---------- */
export const home = ({ at, plates, featured, cart, last }) => page('Fusion Syndicate, Kota Kinabalu', at, html`
<section class="shop"><div class="in">
  <div class="blind"><h1>Fusion Syndicate</h1><p>Nasi lemak, bakso, roasted chicken, burgers and kuih, cooked in KK and sent to your door.</p><a class="go" href="/menu_cart">See the menu</a></div>
  <div class="plates">${plates.map((d, i) => html`<a class="p${i + 1}" href="/menu_cart#d${d.id}"><img src="${photo(d.image)}" alt="" width="300" height="300"><span>${d.name}${i === 0 && `, ${rm(d.price)}`}</span></a>`)}</div>
</div></section>
<div class="tiles"></div>
${last && html`<section class="again"><div class="in">
  ${last.status !== 'delivered'
    ? html`<div><h2>Your order is ${{ received: 'in', cooking: 'cooking', way: 'on the way' }[last.status]}</h2><p>${listOf(last)}</p></div><a class="go small" href="/trackorder">See where it is</a>`
    : html`<div><h2>Same again, ${at.me.first_name}?</h2><p>${listOf(last)}</p></div>${againForm(last)}`}
</div></section>`}
<section class="in today"><h2>On the table today</h2><ul class="dishes">${featured.map((d) => dishRow(d, cart, '/'))}</ul><a class="more" href="/menu_cart">See everything on the menu</a></section>`);

const slip = ({ lines, total, count }) => html`<aside class="slip" data-live="slip"><h2>Your order</h2>
  ${lines.length ? html`<ul>${lines.map((l) => html`<li data-key="${l.id}"><b>${l.quantity}</b><span>${l.name}</span><span>${money(l.price * l.quantity)}</span></li>`)}</ul>` : html`<p class="empty">Nothing yet. Press Add on anything you like.</p>`}
  <div class="sum"><small>${items(count)}</small><span>${rm(total)}</span></div>
  ${lines.length > 0 && html`<a class="go" href="/cart">Check my order</a>`}</aside>`;

export const menu = ({ at, categories, cart, order }) => page('Menu, Fusion Syndicate', at, html`
<nav class="jump" aria-label="Kinds of food"><div class="in">${categories.map(([c]) => html`<a href="#${slug(c)}">${short(c)}</a>`)}</div></nav>
<div class="in counter"><div>
<h1 class="sr">Menu</h1>
${categories.map(([category, dishes]) => (category === 'Drinks'
    ? html`<section class="board" id="${slug(category)}" data-key="${category}"><h2>${category}</h2><ul>${dishes.map((d) => html`<li id="d${d.id}" data-key="${d.id}">${picture(d)}<span>${d.name}${d.about && html`<small>${d.about}</small>`}</span><i></i><span class="price">${money(d.price)}</span>${stepper(d, cart, '/menu_cart')}</li>`)}</ul></section>`
    : html`<section id="${slug(category)}" data-key="${category}"><h2>${short(category)}</h2><ul class="dishes">${dishes.map((d) => dishRow(d, cart, '/menu_cart'))}</ul></section>`))}
</div>${slip(order)}</div>`);

export const about = ({ at, sent, error }) => page('About us, Fusion Syndicate', at, html`
<div class="in split pad"><section class="story">
  <h1>About us</h1>
  <p class="lead">We opened in 2024 so that nobody at the table has to agree on what to eat.</p>
  <p>One of you wants nasi lemak, one wants spaghetti, and somebody always wants dessert first. That’s why bakso, roasted chicken, shawarma and seri muka share one menu here.</p>
  <p>Order online and we’ll send it over, or come to either shop.</p>
  <dl><div><dt>SICC</dt><dd>456 SICC Road, Sabah<br><a href="tel:9876543210">987-654-3210</a></dd></div>
  <div><dt>Suria Sabah</dt><dd>789 Suria Avenue, Sabah<br><a href="tel:5678901234">567-890-1234</a></dd></div></dl>
</section>
<section class="paper" id="contact"><h2>Tell us how it was</h2>
  ${flash(sent && 'Thank you, we got your message.', true)}${flash(error)}
  ${at.me && at.me.role !== 'admin' ? html`<form action="/submit_feedback" method="post" class="stack">
    <label for="message">Your message</label><textarea id="message" name="comment" rows="5" maxlength="1000" required></textarea>
    <p class="hint">We’ll see your name and email with it.</p>
    <button class="go">Send</button></form>`
    : html`<p>Good, bad or a dish we should add, we’d like to know.</p>${!at.me && html`<a class="go small" href="/login">Log in to write to us</a>`}`}
</section></div>`);

/* ---------- log in, sign up, recovery code ---------- */
const door = (title, at, inner) => page(`${title}, Fusion Syndicate`, at, html`<div class="door"><section class="paper"><h1>${title}</h1>${inner}</section></div>`);

export const login = ({ at, error, notice, forgot = false, email = '' }) => door('Log in', at, html`
  <p class="lead" data-waiting${!at.count && html` hidden`}>Your ${items(at.count)} will be waiting on the next page.</p>
  ${flash(!forgot && error)}${flash(notice, true)}
  <form method="post" action="/login" class="stack">
    ${field('Email', 'e_mail', email, html`type="email" autocomplete="username" required`)}
    ${passwordField('Password', 'password', 'current')}
    <button class="go">Log in</button>
  </form>
  <p class="swap">New here? <a href="/signup">Make an account</a></p>
  <details${forgot && html` open`}><summary>Forgot your password?</summary><div class="inside">
    ${flash(forgot && error)}
    <form action="/reset_password" method="post" class="stack">
      <p class="hint">Use the recovery code you got when you signed up.</p>
      ${field('Email', 'reset_mail', '', html`type="email" required`)}
      ${field('Recovery code', 'code', '', html`autocomplete="off" required`)}
      ${passwordField('New password', 'new_password', 'new')}
      <button class="go small">Set new password</button>
    </form></div></details>`);

export const signup = ({ at, error, old = {} }) => door('Make an account', at, html`
  <p class="lead">${at.count > 0 ? `Your ${items(at.count)} will be waiting on the next page.` : 'Takes a minute. We’ll ask for your address when you order.'}</p>
  ${flash(error)}
  <form method="post" action="/signup" class="stack">
    ${field('Name', 'name', old.name, html`maxlength="80" autocomplete="name" required`)}
    ${field('Phone', 'pNumber', old.pNumber, html`type="tel" maxlength="15" autocomplete="tel" required`)}
    ${field('Email', 'e_mail', old.e_mail, html`type="email" maxlength="100" autocomplete="username" required`)}
    ${passwordField('Password', 'password', 'new')}
    <p class="hint">At least 8 characters.</p>
    <button class="go">Make my account</button>
  </form>
  <p class="swap">Already have one? <a href="/login">Log in</a></p>`);

export const recovery = ({ at, heading, code }) => door(heading, at, html`
  <p>This is your recovery code. Save it now, because we only show it once. You’ll need it if you forget your password.</p>
  <p class="recovery-code">${code}</p>
  ${!at.me ? html`<a class="go" href="/login">Log in</a>` : at.count > 0 ? html`<a class="go" href="/cart">Continue to my order</a>` : html`<a class="go" href="/menu_cart">See the menu</a>`}`);

/* ---------- order and demo checkout ---------- */
const METHODS = [
  ['Cash On Delivery', 'Cash', 'Pay the rider at your door'],
  ['Online Payment', 'Online banking', 'Choose your bank below'],
  ['Credit Card', 'Card', 'Debit or credit'],
];
export const cart = ({ at, order, cart: inCart, gone = [], banks, old = {}, error }) => page('My order, Fusion Syndicate', at, html`
<div class="table"><div class="in split">
<section class="slip big" data-live="order"><h1>Your order</h1>
  ${gone.length > 0 && html`<p class="flash bad" role="status">${gone.join(' and ')} just sold out, so ${gone.length > 1 ? 'they’re' : 'it’s'} not in the total.</p>`}
  ${order.lines.length === 0 ? html`<p class="empty">Nothing here yet.</p><a class="go" href="/menu_cart">See the menu</a>` : html`
  <ul>${order.lines.map((l) => html`<li data-key="${l.id}">${l.image ? html`<img src="${photo(l.image)}" alt="" width="84" height="84">` : html`<span class="noimg"></span>`}
    <div><b class="n">${l.name}</b>${rm(l.price)} each</div><span class="price">${rm(l.price * l.quantity)}</span>${stepper(l, inCart, '/cart')}</li>`)}</ul>
  <div class="sum"><span>Total</span><span>${rm(order.total)}</span></div>
  <a class="more" href="/menu_cart">Add something else</a>`}
</section>
<section data-live="send">${order.lines.length > 0 && (!at.me
    ? html`<h2>Who’s it for?</h2><p class="lead">Log in or make an account so the rider knows who to look for. Your order stays as it is.</p>
  <div class="pair"><a class="go" href="/login">Log in</a><a class="go other" href="/signup">Make an account</a></div>`
    : html`<form method="post" action="/payment_gateway" class="stack checkout" data-keep>
  ${flash(error)}
  <h2>Deliver to</h2>
  <p class="for"><b>${fullName(at.me)}</b>${at.me.phone_number}</p>
  <label for="address">Address</label><textarea id="address" name="address" rows="2" maxlength="300" autocomplete="street-address" required>${old.address ?? at.me.address}</textarea>
  <label for="note">Note for the rider, if you like</label><input id="note" name="note" maxlength="150" value="${old.note}" placeholder="Blue gate, call when you arrive">
  <fieldset><legend>Pay with</legend>${METHODS.map(([value, label, hint], i) => html`
    <label class="pick"><input type="radio" name="payment_method" value="${value}"${(old.method ? old.method === value : i === 0) && html` checked`}><span><b>${label}</b>${hint}</span></label>`)}
    <div class="bank"><div><label for="bank">Your bank</label><select id="bank" name="bank">${banks.map((b) => html`<option>${b}</option>`)}</select></div></div>
  </fieldset>
  <button class="go">Send my order, ${rm(order.total)}</button></form>`)}
</section></div></div>`);

export const pay = ({ at, card, bank, total }) => door(card ? 'Pay by card' : `Pay with ${bank}`, at, html`
  <dl class="facts"><div><dt>To</dt><dd>Fusion Syndicate Cafe</dd></div>
  <div><dt>From</dt><dd>${fullName(at.me)}</dd></div>
  ${card && html`<div><dt>Card</dt><dd>0000 0000 0000 0000</dd></div>`}
  <div><dt>Total</dt><dd class="price">${rm(total)}</dd></div></dl>
  <p class="hint">${card ? 'That’s a sample card. This is a demo, so never type in a real one.' : 'This is a demo, so no bank is contacted and no money moves.'}</p>
  <form method="post" action="${card ? '/Card_Method' : '/Bank_Payment_Gateway'}"><button class="go">Pay ${rm(total)}</button></form>
  <p class="swap"><a href="/cart">Back to my order</a></p>`);

const STEPS = { received: 'We got your order', cooking: 'Cooking', way: 'On the way', delivered: 'Delivered' };
export const track = ({ at, order, fresh }) => page('Track an order, Fusion Syndicate', at, html`<div class="table"><div class="in split">
${!order ? html`<section class="paper"><h1>Track an order</h1>${at.me
    ? html`<p>You haven’t ordered anything yet.</p><a class="go" href="/menu_cart">See the menu</a>`
    : html`<p>Log in to see where your order is.</p><a class="go" href="/login">Log in</a>`}</section>` : html`
<section class="paper" data-live="stage" data-status="${order.status}"${order.status !== 'delivered' && html` data-poll`}>
  <h1>${fresh && order.status === 'received' ? 'Got it, thank you' : STEPS[order.status]}</h1>
  <ol class="stages">${STAGES.map((s, i) => html`<li data-key="${s}" class="${i <= STAGES.indexOf(order.status) ? 'done' : ''}"${s === order.status && html` aria-current="step"`}><b>${STEPS[s]}</b>${order.times[s] && html` <time>${when(order.times[s])}</time>`}</li>`)}</ol>
  ${order.status !== 'delivered' && html`<p class="hint">This page updates by itself when the kitchen moves your order along.</p>`}
  ${order.status !== 'delivered' && order.payment_method === 'Cash On Delivery' && html`<p class="cash">Have ${rm(totalOf(order))} ready for the rider.</p>`}
</section>
<section class="slip big"><h2>Order ${order.invoice_number}</h2>
  <ul class="short">${order.items.map((i) => html`<li><b>${i.quantity}</b><span>${i.item_name}</span><span>${money(i.price * i.quantity)}</span></li>`)}</ul>
  <div class="sum"><span>Total</span><span>${rm(totalOf(order))}</span></div>
  <p>${order.address ?? at.me.address}${order.note && html`<br>${order.note}`}</p>
  <p>${order.payment_method}, ${when(order.purchase_date)}</p>
</section>`}</div></div>`);

/* ---------- customer profile ---------- */
export const profile = ({ at, orders, saved, error }) => page('Your account, Fusion Syndicate', at, html`<div class="in split pad">
<section><h1>Hello, ${at.me.first_name}</h1>
  <h2>Your orders</h2>
  ${orders.length === 0 ? html`<p>No orders yet. <a class="more" href="/menu_cart">See the menu</a></p>` : html`<ul class="orders">${orders.map((o) => html`<li>
    <div><b>${when(o.purchase_date)}</b><p>${listOf(o)}</p><a class="more" href="/trackorder?order=${o.invoice_number}">${o.status === 'delivered' ? 'See the slip' : STEPS[o.status]}</a></div>
    <div class="side"><span class="price">${rm(totalOf(o))}</span>${againForm(o, 'Order again')}</div></li>`)}</ul>`}
</section>
<section class="paper"><h2>Your details</h2>
  ${flash(saved && 'Saved.', true)}${flash(error)}
  <form action="/update_profile" method="post" class="stack">
    ${field('Name', 'name', fullName(at.me), html`maxlength="80" autocomplete="name" required`)}
    ${field('Phone', 'phone', at.me.phone_number, html`type="tel" maxlength="15" autocomplete="tel" required`)}
    ${field('Email', 'email', at.me.email, html`type="email" maxlength="100" required`)}
    <label for="address">Address</label><textarea id="address" name="address" rows="2" maxlength="300" autocomplete="street-address">${at.me.address}</textarea>
    <button class="go small">Save</button>
  </form>
  <p class="swap"><a href="/logout">Log out</a></p>
</section></div>`);

/* ---------- admin ---------- */
const DESK = { ...STEPS, received: 'New' };
const NEXT = { received: ['cooking', 'Start cooking'], cooking: ['way', 'Send it out'], way: ['delivered', 'Mark delivered'] };
const moveForm = (o, to, label, cls) => html`<form method="post" action="/admin_order" data-smooth="here"><input type="hidden" name="key" value="${orderKey(o)}"><button class="${cls}" name="to" value="${to}">${label}</button></form>`;
const ticket = (o) => html`<li class="ticket" data-key="${orderKey(o)}">
  <div class="slip"><h3>${DESK[o.status]}</h3><ul>${o.items.map((i) => html`<li><b>${i.quantity}</b><span>${i.item_name}</span><span>${money(i.price * i.quantity)}</span></li>`)}</ul>
    <div class="sum"><span></span><span>${rm(totalOf(o))}</span></div></div>
  <p><b>${o.name}</b>${o.phone && html`<br>${o.phone}`}${o.address && html`<br>${o.address}`}${o.note && html`<br>“${o.note}”`}</p>
  <p class="hint">${when(o.purchase_date)}, ${o.payment_method}, ${o.invoice_number}</p>
  <div class="pair">${moveForm(o, ...NEXT[o.status], 'go small')}${o.status !== 'received' && moveForm(o, STAGES[STAGES.indexOf(o.status) - 1], 'Back a step', 'quiet')}</div></li>`;

export const adminProfile = ({ at, open, past, total, today, feedback, filters }) => page('Orders, Fusion Syndicate admin', at, html`<div class="in pad">
<div class="bar"><h1>Orders</h1><p data-live="today">${today.orders} today, ${rm(today.sales)}</p><a class="more" href="/logout">Log out</a></div>
<div data-live="tickets">${open.length === 0 ? html`<p class="lead">Nothing waiting. New orders show up here.</p>` : html`<ul class="tickets">${open.map(ticket)}</ul>`}</div>
<section class="block"><h2>Finished orders</h2>
  <form method="get" class="filter"><label>From <input type="date" name="start_date" value="${filters.start_date}"></label><label>To <input type="date" name="end_date" value="${filters.end_date}"></label><button class="go small">Show</button> <a class="more" href="/adminprofile">Clear</a></form>
  <div data-live="past">${past.length === 0 ? html`<p>None to show.</p>` : html`<ul class="orders">${past.map((o) => html`<li data-key="${o.invoice_number}"><div><b>${o.name}</b> <span class="hint">${when(o.purchase_date)}, ${o.payment_method}, ${o.invoice_number}</span><p>${listOf(o)}</p></div><span class="price">${rm(totalOf(o))}</span></li>`)}</ul>`}
  ${total.all > total.shown && html`<p class="hint">Showing the newest ${total.shown} of ${total.all} orders. Use the dates to see older ones.</p>`}</div>
</section>
<section class="block"><h2>What customers said</h2>
  <form method="get" class="filter"><label>Email <input type="email" name="feedback_email" value="${filters.feedback_email}"></label><button class="go small">Show</button></form>
  <div data-live="said">${feedback.length === 0 ? html`<p>No messages to show.</p>` : html`<ul class="orders">${feedback.map((f) => html`<li data-key="${f.id}"><div><b>${f.name}</b> <span class="hint">${f.email}, ${when(f.created_at)}</span><p>${f.comment}</p></div>
    <form action="/delete_feedback" method="post" data-smooth="here"><input type="hidden" name="feedback_id" value="${f.id}"><button class="quiet" data-confirm="Delete this message?">Delete</button></form></li>`)}</ul>`}</div>
</section></div>`);

export const adminMenu = ({ at, categories, notice }) => page('Edit menu, Fusion Syndicate admin', at, html`<div class="in pad">
<div class="bar"><h1>Edit menu</h1><a class="go small" href="/admin_menu?edit=new">Add a dish</a></div>
${flash(notice, true)}
<div data-live="dishes">${categories.map(([category, dishes]) => html`<section class="block"><h2>${category}</h2><ul class="orders">${dishes.map((d) => html`<li class="adish" data-key="${d.id}">
  ${d.image ? html`<img src="${photo(d.image)}" alt="" width="64" height="64" loading="lazy">` : html`<span class="nophoto">No photo</span>`}
  <div><b>${d.name}</b><p>${rm(d.price)}${d.sold_out && html` <span class="gone">Sold out</span>`}</p></div>
  <div class="pair"><form method="post" action="/admin_menu" data-smooth><input type="hidden" name="id" value="${d.id}"><button class="quiet" name="action" value="${d.sold_out ? 'back' : 'sold_out'}">${d.sold_out ? 'Back on' : 'Sold out'}</button></form>
  <a class="go small" href="/admin_menu?edit=${d.id}">Edit</a></div></li>`)}</ul></section>`)}</div></div>`);

export const adminDish = ({ at, dish, categories, error }) => page(`${dish.id ? 'Edit' : 'Add'} a dish, Fusion Syndicate admin`, at, html`<div class="in pad narrow">
<h1>${dish.id ? dish.name : 'Add a dish'}</h1>${flash(error)}
<form method="post" action="/admin_menu" class="stack" id="dish"><input type="hidden" name="id" value="${dish.id}">
  ${field('Name', 'name', dish.name, html`maxlength="100" required`)}
  ${field('Price in RM', 'price', dish.price === undefined || dish.price === '' ? '' : Number.isFinite(Number(dish.price)) ? money(dish.price) : dish.price, html`type="number" step="0.01" min="0" max="9999" required`)}
  ${field('Kind of food', 'category', dish.category, html`maxlength="60" list="kinds" required`)}<datalist id="kinds">${categories.map((c) => html`<option value="${c}">`)}</datalist>
  ${field('What’s in it', 'about', dish.about, html`maxlength="120"`)}
  <fieldset><legend>Photo</legend><div class="photos" id="photos">
    <label><input type="radio" name="image" value=""${!dish.image && html` checked`}><span class="nophoto">No photo</span></label>
    ${[...new Set([dish.image, ...PHOTOS])].filter(Boolean).map((name) => html`<label><input type="radio" name="image" value="${name}"${dish.image === name && html` checked`}><img src="${photo(name)}" alt="${name}" width="92" height="92"></label>`)}
  </div>
  <label class="upload" for="upload" hidden>Use your own photo</label><input type="file" id="upload" accept="image/*" hidden><p class="hint" id="uploading" role="status"></p></fieldset>
  <div class="pair"><button class="go" name="action" value="${dish.id ? 'update' : 'add'}">Save</button><a class="more" href="/admin_menu">Cancel</a>
  ${dish.id && html`<button class="quiet" name="action" value="delete" formnovalidate data-confirm="Delete ${dish.name} from the menu?">Delete this dish</button>`}</div>
</form></div>`);

export const message = ({ at = {}, title, text }) => door(title, at, html`<p>${text}</p><a class="go" href="/">Back to the home page</a>`);
