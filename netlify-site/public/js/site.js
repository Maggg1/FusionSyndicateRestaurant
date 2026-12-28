// Small page behaviours. Pages still work without them.
document.addEventListener('click', (event) => {
  const el = event.target.closest('a[data-confirm], button[data-confirm]');
  if (el && !confirm(el.dataset.confirm)) event.preventDefault();
  const toggle = event.target.closest('[data-toggle]');
  if (toggle) {
    const box = document.getElementById(toggle.dataset.toggle);
    box.hidden = !box.hidden;
  }
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (form.dataset.confirm && !confirm(form.dataset.confirm)) { event.preventDefault(); return; }
  if (!('add' in form.dataset)) return;
  event.preventDefault();
  fetch(form.getAttribute('action'), {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams(new FormData(form)),
  })
    .then((response) => response.json())
    .then((data) => {
      if (!data.success) { alert(data.message); return; }
      const count = document.getElementById('cart-count');
      if (count) count.textContent = data.cart_count;
      const note = document.getElementById('cart-notification');
      note.hidden = false;
      clearTimeout(note.timer);
      note.timer = setTimeout(() => { note.hidden = true; }, 2000);
    })
    .catch(() => alert('Something went wrong. Please try again.'));
});

// Food photo missing: fall back to the logo.
document.addEventListener('error', (event) => {
  const img = event.target;
  if (img.tagName === 'IMG' && img.src.includes('/img/menu/')) img.src = '/img/logo.png';
}, true);

const method = document.getElementById('payment_method');
if (method) {
  const bank = document.getElementById('bankSelection');
  const show = () => { bank.hidden = method.value === 'Cash On Delivery'; };
  method.addEventListener('change', show);
  show();
}

// The About page's contact section starts tinted and clears as you scroll.
const contact = document.querySelector('.sec-3');
if (contact) {
  window.addEventListener('scroll', () => {
    const opacity = Math.min(1, Math.max(0, 1 - window.scrollY / 200));
    contact.style.backgroundColor = `rgba(133, 114, 89, ${opacity})`;
  });
}

// Pretend delivery progress, as in trackorder.php.
const bar = document.getElementById('progressBar');
if (bar) {
  const status = document.getElementById('orderStatus');
  const steps = ['Cooking', 'Preparing for Delivery', 'Sent to Customer'];
  let progress = 0;
  let index = 0;
  const tick = () => {
    if (progress < 100) {
      progress = Math.min(progress + 33, 100);
      index = Math.min(index + 1, steps.length - 1);
      bar.style.width = `${progress}%`;
      bar.textContent = `(${progress}%)`;
      status.textContent = `🚚 Status: ${steps[index]}`;
      setTimeout(tick, 4000);
      return;
    }
    bar.textContent = 'Done Delivery (100%)';
    status.textContent = '🚚 Status: Done Delivery (100%)';
    const box = document.querySelector('.track-container');
    if (box.dataset.method === 'Cash On Delivery') {
      const note = document.createElement('p');
      note.className = 'cod-note';
      note.textContent = 'Please make full payment before taking the food.';
      box.append(note);
    }
  };
  tick();
}
document.querySelectorAll('img[src*="/img/menu/"]').forEach((img) => {
  if (img.complete && img.naturalWidth === 0) img.src = '/img/logo.png';
});
