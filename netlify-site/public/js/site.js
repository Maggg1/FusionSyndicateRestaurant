// Small page behaviours. Every form also works without them.
const swap = (html) => {
  const fresh = new DOMParser().parseFromString(html, 'text/html');
  document.querySelectorAll('[data-live]').forEach((old) => {
    const now = fresh.querySelector(`[data-live="${old.dataset.live}"]`);
    if (!now || now.isEqualNode(old)) return;
    const used = old.contains(document.activeElement) && document.activeElement;
    // The checkout form keeps what was typed; only its total changes.
    const typed = old.querySelector('form[data-keep]');
    const next = typed && now.querySelector('form[data-keep]');
    if (next) { typed.querySelector('button.go').textContent = next.querySelector('button.go').textContent; return; }
    old.replaceWith(now);
    if (!used) return;
    const same = used.id ? document.getElementById(used.id) : [...now.querySelectorAll('button[name=action]')].find((b) => b.value === used.value && b.form.item_id.value === used.form?.item_id?.value);
    (same ?? now.querySelector('button, a'))?.focus({ preventScroll: true });
  });
};

// Plus and minus: change the number at once, then let the site's answer settle it.
let latest = 0;
document.addEventListener('submit', async (event) => {
  const form = event.target;
  const button = event.submitter;
  if (button?.dataset.confirm && !confirm(button.dataset.confirm)) { event.preventDefault(); return; }
  if (!form.matches('.step')) return;
  event.preventDefault();
  const number = form.querySelector('b');
  if (number) number.textContent = Math.max(0, Number(number.textContent) + (button.value === 'increase' ? 1 : -1));
  else form.classList.add('busy');
  const turn = ++latest;
  try {
    const answer = await fetch(form.getAttribute('action'), {
      method: 'POST', headers: { 'X-Live': '1' }, body: new URLSearchParams([...new FormData(form), ['action', button.value]]),
    });
    const text = await answer.text();
    if (!answer.ok) throw new Error(String(answer.status));
    if (turn === latest) swap(text);
  } catch {
    location.reload();
  }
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
      say('Photo added. Press Save to use it.');
    } catch {
      say('That photo didn’t work. Try a JPG or PNG.');
    }
    upload.value = '';
  });
}

// A photo that won't load leaves its space empty instead of a broken icon.
document.addEventListener('error', (event) => { if (event.target.tagName === 'IMG') event.target.classList.add('lost'); }, true);
