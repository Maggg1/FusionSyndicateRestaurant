import { html, money, localTime, localDate } from './html.mjs';

const upper = (s) => String(s ?? '').replace(/^./, (c) => c.toUpperCase());

function page({ title, body, css = [], bodyClass = '' }) {
  return html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<link rel="icon" href="/img/logo.png">
${css.map((name) => html`<link rel="stylesheet" href="/css/${name}.css">
`)}<script src="/js/site.js" defer></script>
</head>
<body class="${bodyClass}">
<p class="demo-note">Student project demo: no real food, orders or payments. Please use made-up details.</p>
${body}
</body>
</html>`;
}

/* ---------- shared pieces ---------- */
function header(me, { cart = 'Cart', count = null } = {}) {
  const icons = me
    ? html`
      <a href="${me.role === 'admin' ? '/adminprofile' : '/customerprofile'}" class="profile"><img src="/img/profile.svg" alt="Profile" class="icon"> <span>Welcome, ${upper(me.first_name)} (${upper(me.role)})</span></a>
      ${me.role !== 'admin' && cart && html`<a href="/cart"><img src="/img/cart.svg" alt="Cart" class="icon"> ${count !== null && html`<span id="cart-count" class="cart-badge">${count}</span> `}<span class="login-text">${cart}</span></a>`}
      <a href="/logout" data-confirm="Are you sure you want to log out?"><img src="/img/logout.svg" alt="Logout" class="icon"> <span class="login-text">Logout</span></a>`
    : html`<a href="/login" class="login"><img src="/img/profile.svg" alt="Profile" class="icon"> <span class="login-text">Login</span></a>`;
  return html`<header>
  <div class="head1">
    <div class="logo"><a href="/"><img src="/img/logo.png" alt="Fusion Syndicate Logo"></a></div>
    <nav><ul>
      <li><a href="/">Home</a></li>
      <li><a href="/menu_cart">Menus</a></li>
      <li><a href="/AboutUs">About Us</a></li>
    </ul></nav>
    <div class="icons">${icons}</div>
  </div>
</header>`;
}

const footer = html`<footer>
  <div class="footer-social-links">
    <a href="https://www.facebook.com/" target="_blank" rel="noopener"><img src="/img/fb.png" alt="Facebook"></a>
    <a href="https://www.instagram.com/" target="_blank" rel="noopener"><img src="/img/ig.jpg" alt="Instagram"></a>
    <a href="https://www.tiktok.com/" target="_blank" rel="noopener"><img src="/img/tt.png" alt="TikTok"></a>
  </div>
  <div class="footer-copy">
    <p>&copy; 2024 Fusion Syndicate Online Ordering System</p>
    <p>Developed by: Amirul, Magdalene, Adden</p>
  </div>
</footer>`;

const flash = (text, good = false) => text && html`<p class="flash ${good ? 'good' : 'bad'}" role="status">${text}</p>`;

/* ---------- public pages ---------- */
export const home = ({ me, featured }) => page({
  title: 'Fusion Syndicate Online Ordering System',
  css: ['styles', 'home'],
  body: html`<div class="container">
${header(me)}
<section class="first">
  <div class="yessir">
    <h1>The Best Restaurant in Kota Kinabalu</h1>
    <p>100% satisfaction guaranteed! If you are not happy, we will make it right.</p>
    <a href="/menu_cart" class="button">Order Now</a>
  </div>
</section>
<section class="menu-section">
  <h2 class="menu-title">Featured Menu</h2>
  <div class="menu-container">${featured.map((item) => html`
    <div class="menu-item">
      <img src="/img/menu/${item.image}" alt="${item.name}">
      <h3>${item.name}</h3>
      <span class="price">RM${money(item.price)}</span>
      <a href="/menu_cart">Order Now</a>
    </div>`)}
  </div>
</section>
${footer}
</div>`,
});

export const menu = ({ me, categories, count }) => page({
  title: 'Order Menu',
  css: ['styles', 'menu'],
  body: html`${header(me, { cart: 'Browse Cart', count })}
<div id="cart-notification" role="status" hidden>Item added to cart!</div>
<h2>Menu</h2>
${categories.map(([category, items]) => html`<h3 class="menu-section-header">${category}</h3>
<ul class="menu-list">${items.map((item) => html`
  <li><img src="/img/menu/${item.image}" alt="${item.name}" class="menu-item-image">
    <span class="menu-item-name">${item.name}</span>
    <span class="menu-item-price">RM ${money(item.price)}</span>
    <form method="post" action="/add_to_cart" data-add>
      <input type="hidden" name="item_id" value="${item.id}">
      <label for="q${item.id}">Quantity: </label><input type="number" id="q${item.id}" name="quantity" min="1" max="99" value="1"><button type="submit" class="add-to-cart-btn">Add to Cart</button>
    </form></li>`)}
</ul>`)}`,
});

export const about = ({ me, sent, error }) => page({
  title: 'Fusion Syndicate Online Ordering System',
  css: ['styles', 'about'],
  body: html`<div class="container">
${header(me)}
<section class="sec-1">
  <section class="sec-2">
    <h2>About Us</h2>
    <img src="/img/logo.png" alt="Fusion Syndicate">
    <p>Welcome to Fusion Syndicate, where culinary artistry meets a vibrant dining experience. Our passion for exquisite flavors and innovative dishes drives us to create memorable dining moments for our guests.</p>
    <p>Our Story: Founded in 2024, Fusion Syndicate has quickly become a beloved dining destination in Sabah. Our team of talented chefs combines traditional cooking techniques with modern flair to create a unique fusion cuisine that delights the senses.</p>
    <p>Our Philosophy: At Fusion Syndicate, we believe in using only the freshest ingredients sourced from local producers whenever possible. We are committed to sustainability and strive to minimize our environmental impact.</p>
    <p>Our Promise: We are dedicated to providing exceptional service and a warm, inviting atmosphere for every guest. Whether you're joining us for a casual meal or a special celebration, we promise to make your experience at Fusion Syndicate unforgettable.</p>
    <p>Join Us: Come and discover the magic of Fusion Syndicate. Indulge in our culinary creations, crafted with care and passion. We look forward to welcoming you to our table.</p>
  </section>
  <section class="sec-3" id="contact">
    <h2>Contact Us</h2>
    <p>SICC Sabah Address: 456 SICC Road, Sabah<br>
      Phone: 987-654-3210<br>
      Suria Sabah Address: 789 Suria Avenue, Sabah<br>
      Phone: 567-890-1234<br><br>
      For inquiries, reservations, or feedback, please contact us using the information provided above. We look forward to serving you!</p>
    ${flash(sent && 'Feedback submitted successfully!', true)}${flash(error)}
    <form action="/submit_feedback" method="post">
      <div class="form-group"><label for="name">Name</label><input type="text" id="name" value="${me?.first_name}" readonly></div>
      <div class="form-group"><label for="email">Email</label><input type="email" id="email" value="${me?.email}" readonly></div>
      <div class="form-group"><label for="message">Message</label><textarea id="message" name="comment" rows="4" maxlength="1000" required></textarea></div>
      ${me ? html`<button type="submit">Submit</button>` : html`<a class="submit-link" href="/login">Log in to send feedback</a>`}
    </form>
  </section>
</section>
${footer}
</div>`,
});

const entryHero = (title, size, links) => html`<section class="first">
  <div class="entry-title ${size}">${title}</div>
  <div class="bottomright">${links.map(([label, href]) => html`<a class="entry-button" href="${href}">${label}</a> `)}</div>
</section>`;

export const login = ({ error, notice, forgot = false }) => page({
  title: 'Log in - Fusion Syndicate',
  css: ['styles', 'entry'],
  body: html`${entryHero('Log In Fusion Syndicate', 'big', [['Signup', '/signup'], ['Home', '/']])}
<section class="body_input">
  <div class="entry-lead">Welcome Syndicate Member.</div>
  <div class="entry-box">
    ${flash(error)}${flash(notice, true)}
    <form method="post" action="/login">
      <input class="text" name="e_mail" type="email" placeholder="Email" aria-label="Email" autocomplete="username" required>
      <input class="text" name="password" type="password" placeholder="Password" aria-label="Password" autocomplete="current-password" required>
      <input class="wide-button" type="submit" value="Log In">
    </form>
    <button class="wide-button" type="button" data-toggle="forgotForm">Forgot Password?</button>
    <form id="forgotForm" action="/reset_password" method="post" ${!forgot && html`hidden`}>
      <p class="hint">Use the recovery code you got when you signed up.</p>
      <input class="text" name="e_mail" type="email" placeholder="Enter your email" aria-label="Enter your email" required>
      <input class="text" name="code" type="text" placeholder="Recovery code" aria-label="Recovery code" autocomplete="off" required>
      <input class="text" name="new_password" type="password" placeholder="Enter new password" aria-label="Enter new password" autocomplete="new-password" minlength="8" maxlength="200" required>
      <input class="wide-button" type="submit" value="Reset Password">
    </form>
  </div>
</section>
<section class="promo">
  <div><iframe src="https://www.youtube.com/embed/L5uJE1p0Dos" title="Fusion food video" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
  <div class="promo-text">
    <h2>Introducing the ultimate feast for your taste buds... <br>Fusion Syndicate!</h2>
    <p>From our signature Original Recipe chicken to our mouthwatering sides and refreshing drinks,<br>FS offers a delicious meal for every craving.</p>
  </div>
</section>
${footer}`,
});

const field = (label, name, attrs, value) => html`<label for="${name}">${label}</label>
<input class="text" id="${name}" name="${name}" value="${value}" ${attrs} required>`;

export const signup = ({ error, old = {} }) => page({
  title: 'Sign Up - Fusion Syndicate',
  css: ['styles', 'entry'],
  body: html`${entryHero('Sign Up - Fusion Syndicate', 'medium', [['Home', '/'], ['Login', '/login']])}
<section class="body_input">
  <div class="entry-lead"><strong>Join Fusion Syndicate Today!</strong></div>
  <div class="entry-box labelled">
    ${flash(error)}
    <form method="post" action="/signup">
      ${field('First Name:', 'first_name', html`placeholder="First Name" maxlength="50"`, old.first_name)}
      ${field('Last Name:', 'last_name', html`placeholder="Last Name" maxlength="50"`, old.last_name)}
      ${field('Phone Number:', 'pNumber', html`placeholder="Phone Number" maxlength="15"`, old.pNumber)}
      ${field('Address:', 'address', html`placeholder="Address" maxlength="300"`, old.address)}
      ${field('Email:', 'e_mail', html`type="email" placeholder="example@fusion.com" maxlength="100"`, old.e_mail)}
      ${field('Password:', 'password', html`type="password" placeholder="Password" autocomplete="new-password" minlength="8" maxlength="200"`, '')}
      <input class="text" type="password" name="password2" placeholder="Retype Password" aria-label="Retype Password" autocomplete="new-password" minlength="8" maxlength="200" required>
      <input type="submit" class="wide-button" value="Sign Up">
    </form>
  </div>
</section>
${footer}`,
});

export const recovery = ({ heading, code }) => page({
  title: 'Your recovery code - Fusion Syndicate',
  css: ['styles', 'entry'],
  body: html`${entryHero('Fusion Syndicate', 'medium', [['Home', '/'], ['Login', '/login']])}
<section class="body_input">
  <div class="entry-lead"><strong>${heading}</strong></div>
  <div class="entry-box">
    <p>Your recovery code:</p>
    <p class="recovery-code">${code}</p>
    <p class="hint">Save it now, because it is shown only once. You need it if you ever forget your password.</p>
    <a class="wide-button" href="/login">Log In</a>
  </div>
</section>
${footer}`,
});

/* ---------- cart and demo checkout ---------- */
export const cart = ({ items, total }) => page({
  title: 'Cart',
  css: ['card'],
  body: html`<div class="cart-container">
  <h2>Your Cart</h2>
  <div class="cart-items">${items.length === 0 ? html`<p>Your cart is empty.</p>` : html`
    <ul>${items.map((item) => html`
      <li><span>${item.name} - Rm ${money(item.price)} x ${item.quantity}</span>
        <form class="cart-item-controls" method="post" action="/update_cart">
          <input type="hidden" name="item_id" value="${item.id}">
          <button name="action" value="increase" aria-label="Add one ${item.name}">+</button>
          <button name="action" value="decrease" aria-label="Take away one ${item.name}">-</button>
          <button name="action" value="remove">Remove</button>
        </form></li>`)}
    </ul>
    <div class="cart-total"><strong>Total Price: Rm ${money(total)}</strong></div>`}
  </div>
  ${items.length > 0 && html`<a href="/payment_gateway" class="bar-button green">Proceed to Payment</a>`}
  <a href="/menu_cart" class="bar-button blue later">Back to Menu</a>
</div>`,
});

export const gateway = ({ total, banks }) => page({
  title: 'Payment Gateway',
  css: ['card'],
  body: html`<div class="payment-container">
  <h2>Payment Gateway</h2>
  <form method="post" action="/payment_gateway" class="payment-form">
    <label for="payment_method">Select Payment Method:</label>
    <select name="payment_method" id="payment_method" required>
      <option value="Cash On Delivery">Cash On Delivery</option>
      <option value="Credit Card">Credit/Debit Card</option>
      <option value="Online Payment">Online Payment</option>
    </select>
    <div id="bankSelection"><label for="bank">Select Your Bank:</label>
      <select name="bank" id="bank">${banks.map((b) => html`<option value="${b}">${b}</option>`)}</select></div>
    <p class="strong">Total Price: RM ${money(total)}</p>
    <p>Customer need to pay at rider when using <strong>Cash On Delivery</strong> Method</p>
    <button type="submit" class="bar-button green">Confirm Payment</button>
    <a href="/cart" class="bar-button red">Back</a>
  </form>
</div>`,
});

export const pay = ({ me, card, bank, total }) => page({
  title: card ? 'Card Payment Gateway' : 'Online Payment Gateway',
  css: ['card'],
  bodyClass: 'serif',
  body: html`<header><h1>${card ? 'Card Payment Gateway' : 'Online Payment Gateway'}</h1></header>
<div class="payment-container">
  <h1>${bank}</h1>
  <h2>${card ? 'Card Details' : 'Purchase Details'}</h2>
  <p><strong>Name:</strong> ${me.first_name}</p>
  ${card && html`<pre><strong>Card No:</strong> 0000 0000 0000 0000   <strong>Cv No:</strong> 000
                          <strong>Exp Date:</strong> 2028</pre>
  <p class="sample">Sample card for the demo. Never enter a real one.</p>`}
  <p><strong>Payment To:</strong> Fusion Syndicate Cafe</p>
  <p><strong>Total Payment:</strong> RM ${money(total)}</p>
  <form method="post" action="${card ? '/Card_Method' : '/Bank_Payment_Gateway'}">
    <button type="submit" class="bar-button blue bold">Make Payment</button>
    <a href="/payment_gateway" class="bar-button red bold">Back</a>
  </form>
</div>`,
});

export const success = ({ invoice }) => page({
  title: 'Payment Successful',
  css: ['card'],
  body: html`<div class="success-container">
  <h2 class="success-message">Order Successful!</h2>
  <p class="invoice">Your Invoice Number: <strong>${invoice}</strong></p>
  <p>This is a demo, so no money was taken.</p>
  <a href="/" class="home-button">Back to Home</a>
  <a href="/trackorder" class="home-button">Track Your Order</a>
</div>`,
});

export const track = ({ me, order }) => page({
  title: 'Track Purchase',
  css: ['styles', 'track'],
  body: html`${header(me, { cart: null })}
<div class="track-container"${order && html` data-method="${order.payment_method}"`}>
  <h2>Track Your Purchase</h2>
  ${!order ? html`<p>No recent purchases found.</p>` : html`
  <div class="order-info">
    <p><strong>Invoice Number:</strong> #${order.invoice_number}</p>
    <p><strong>Delivery Address:</strong> ${me.address}</p>
    <p><strong>Payment Method:</strong> ${order.payment_method}</p>
    <p><strong>Purchase Date:</strong> ${localTime(order.purchase_date)}</p>
  </div>
  <div class="order-status" id="orderStatus" role="status">🚚 Status: Cooking</div>
  <div class="purchased-items">
    <h3>Purchased Items:</h3>
    <ul>${order.items.map((i) => html`<li>${i.item_name} (x${i.quantity}) - RM${money(i.price)}</li>`)}</ul>
  </div>
  <div class="progress-container"><div class="progress-bar" id="progressBar">Cooking (0%)</div></div>`}
</div>
${footer}`,
});

/* ---------- customer profile ---------- */
function historyRows(orders) {
  const days = new Map();
  for (const order of orders) {
    const day = localDate(order.purchase_date);
    days.set(day, [...(days.get(day) ?? []), ...[...order.items].reverse()]);
  }
  return [...days].map(([day, items]) => items.map((item, i) => html`<tr>
    ${i === 0 && html`<td rowspan="${items.length}" class="day">${day}</td>`}
    <td>#${item.id}</td><td>${item.item_name}</td><td>RM${money(item.price)}</td><td>${item.quantity}</td><td>Rm${money(item.price * item.quantity)}</td></tr>`));
}

export const profile = ({ me, orders, saved, error }) => page({
  title: 'Customer Profile',
  css: ['styles', 'profile'],
  body: html`<section class="first">
  <div class="profile-title">Welcome, ${me.first_name} ${me.last_name}<br>This is Your Profile.</div>
  <div class="button"><a href="/" class="button">Home</a> <a href="/logout" class="button" data-confirm="Are you sure you want to logout?">Logout</a></div>
</section>
<section class="profile-nav"><nav><ul>
  <li><a href="/menu_cart">Menus</a></li><li><a href="/AboutUs">About Us</a></li><li><a href="/trackorder">Track Order</a></li>
</ul></nav></section>
<section>
  <img id="gmbr" src="/img/profile.svg" alt="Profile Picture">
  ${flash(saved && 'Your details were updated.', true)}${flash(error)}
  <div class="profile-info">
    <p><strong>Full Name:</strong> ${me.first_name} ${me.last_name}</p>
    <p><strong>Address:</strong> ${me.address}</p>
    <p><strong>Phone Number:</strong> ${me.phone_number}</p>
    <p><strong>Email:</strong> ${me.email}</p>
  </div>
  <button class="button outlined" type="button" data-toggle="editProfileForm">Change Details</button>
  <div class="edit-profile" id="editProfileForm" hidden>
    <h3>Edit Profile</h3>
    <form action="/update_profile" method="post" data-confirm="Are you sure you want to update your details?">
      <label for="first_name">First Name:</label><input type="text" id="first_name" name="first_name" value="${me.first_name}" maxlength="50" required>
      <label for="last_name">Last Name:</label><input type="text" id="last_name" name="last_name" value="${me.last_name}" maxlength="50" required>
      <label for="address">Address:</label><input type="text" id="address" name="address" value="${me.address}" maxlength="300" required>
      <label for="phone">Phone Number:</label><input type="text" id="phone" name="phone" value="${me.phone_number}" maxlength="15" required>
      <label for="email">Email:</label><input type="email" id="email" name="email" value="${me.email}" maxlength="100" required>
      <button type="submit">Save Changes</button>
    </form>
  </div>
  <div class="purchase-history">
    <h3>Purchase History</h3>
    ${orders.length === 0 ? html`<p>No purchase history available.</p>` : html`<table>
      <thead><tr><th>Order Date</th><th>Order ID</th><th>Item</th><th>Price</th><th>Quantity</th><th>Total</th></tr></thead>
      <tbody>${historyRows(orders)}</tbody></table>`}
  </div>
</section>`,
});

/* ---------- admin ---------- */
export const adminProfile = ({ me, purchases, feedback, filters }) => page({
  title: 'Admin Profile',
  css: ['styles', 'admin'],
  body: html`<section class="first">
  <div class="admin-title"><p>Welcome Admin, ${me.first_name} ${me.last_name}!</p><p>Email: ${me.email}</p></div>
  <div class="button"><a href="/" class="button">Home</a> <a href="/logout" class="button" data-confirm="Are you sure you want to logout?">Logout</a></div>
</section>
<nav><ul>
  <li><a href="/admin_menu">Manage Menu</a></li><li><a href="/menu_cart">Menus</a></li><li><a href="/AboutUs">About Us</a></li>
</ul></nav>
<img id="gmbr" src="/img/profile.svg" alt="">
<div class="customer-list">
  <h3>Customer Purchase History</h3>
  <form method="get">
    <label for="start_date">Start Date:</label> <input type="date" id="start_date" name="start_date" value="${filters.start_date}">
    <label for="end_date">End Date:</label> <input type="date" id="end_date" name="end_date" value="${filters.end_date}">
    <button type="submit">Filter</button> <a class="plain-button" href="/adminprofile">Clear</a>
  </form>
  <div class="scroll"><table>
    <tr><th>Customer Name</th><th>Item Purchased</th><th>Quantity</th><th>Price (RM)</th><th>Total Amount (RM)</th><th>Payment Method</th><th>Invoice Number</th><th>Purchase Date</th></tr>
    ${purchases.orders.map((o) => o.items.map((i) => html`<tr><td>${o.name}</td><td>${i.item_name}</td><td>${i.quantity}</td><td>Rm${money(i.price)}</td><td>Rm${money(i.price * i.quantity)}</td><td>${o.payment_method}</td><td>${o.invoice_number}</td><td>${localTime(o.purchase_date)}</td></tr>`))}
  </table></div>
  ${purchases.total > purchases.orders.length && html`<p>Showing the newest ${purchases.orders.length} of ${purchases.total} orders. Use the dates to see older ones.</p>`}
</div>
<div class="comments-section">
  <h3>Customer Feedback</h3>
  <form method="get"><label>Email: <input type="email" name="feedback_email" value="${filters.feedback_email}"></label> <button type="submit">Filter</button></form>
  <div class="scroll"><table>
    <tr><th>Customer Name</th><th>Customer Email</th><th>Comment</th><th>Date</th><th>Action</th></tr>
    ${feedback.map((f) => html`<tr><td>${f.name}</td><td>${f.email}</td><td>${f.comment}</td><td>${localTime(f.created_at)}</td>
      <td><form action="/delete_feedback" method="post"><input type="hidden" name="feedback_id" value="${f.id}"><button type="submit" class="delete-btn">Delete</button></form></td></tr>`)}
  </table></div>
</div>`,
});

export const adminMenu = ({ categories, error, notice }) => page({
  title: 'Admin Menu Management',
  css: ['styles', 'admin-menu'],
  body: html`<nav><a href="/adminprofile">Admin Profile</a> <a href="/">Home</a></nav>
<h2>Manage Menu</h2>
${flash(error)}${flash(notice, true)}
<h3>Add New Item</h3>
<form method="post" action="/admin_menu" class="add-form">
  <input type="text" name="name" placeholder="Item Name" aria-label="Item Name" maxlength="100" required>
  <input type="number" step="0.01" min="0" max="9999" name="price" placeholder="Price" aria-label="Price" required>
  <input type="text" name="category" placeholder="Category" aria-label="Category" maxlength="60" required>
  <input type="text" name="image" placeholder="Image Filename" aria-label="Image Filename" maxlength="100" required>
  <button type="submit" name="action" value="add">Add Item</button>
</form>
<h3>Existing Menu Items</h3>
${categories.length === 0 ? html`<p>No menu items available.</p>` : html`<div class="scroll"><table>
${categories.map(([category, items]) => html`<tr><th colspan="4" class="category-header">${category}</th></tr>
<tr><th>Name</th><th>Price</th><th>Image</th><th>Actions</th></tr>
${items.map((item) => html`<tr>
  <td><input form="i${item.id}" type="text" name="name" value="${item.name}" aria-label="Name" maxlength="100" required></td>
  <td><input form="i${item.id}" type="number" step="0.01" min="0" max="9999" name="price" value="${money(item.price)}" aria-label="Price" required></td>
  <td><input form="i${item.id}" type="text" name="image" value="${item.image}" aria-label="Image" maxlength="100" required></td>
  <td><form method="post" action="/admin_menu" id="i${item.id}"><input type="hidden" name="id" value="${item.id}">
    <button type="submit" name="action" value="update" data-confirm="Are you sure you want to update this menu item?">Update</button>
    <button type="submit" name="action" value="delete" data-confirm="Are you sure you want to delete this menu item?">Delete</button></form></td>
</tr>`)}`)}
</table></div>`}`,
});

export const message = ({ title, text }) => page({
  title,
  css: ['card'],
  body: html`<div class="success-container"><h2>${title}</h2><p>${text}</p><a href="/" class="home-button">Back to Home</a></div>`,
});
