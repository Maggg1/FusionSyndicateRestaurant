// Tagged template that escapes everything put into it, so nothing a visitor
// types can become markup. raw() marks strings this site built itself.
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => MAP[c]);

class Raw { constructor(text) { this.text = text; } toString() { return this.text; } }
export const raw = (text) => new Raw(text);

const put = (value) =>
  value instanceof Raw ? value.text
  : Array.isArray(value) ? value.map(put).join('')
  : value === false || value === null || value === undefined ? ''
  : esc(value);

export const html = (strings, ...values) =>
  raw(strings.reduce((out, part, i) => out + part + (i < values.length ? put(values[i]) : ''), ''));

export const money = (n) => Number(n).toFixed(2);

const clock = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'short', timeStyle: 'medium' });
export const localTime = (iso) => clock.format(new Date(iso)); // 2025-04-15 10:38:44
export const localDate = (iso) => localTime(iso).slice(0, 10);
const spoken = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
export const when = (iso) => spoken.format(new Date(iso)).replace(/ (am|pm)$/i, (m) => m.toUpperCase()); // 29 Dec, 10:38 AM
