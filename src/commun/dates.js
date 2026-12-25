const f = (o) => new Intl.DateTimeFormat('fr-BE', o);
const FMT = {
  time: f({ hour: '2-digit', minute: '2-digit' }), day: f({ weekday: 'long', day: 'numeric', month: 'long' }),
  dayYear: f({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), short: f({ weekday: 'short', day: 'numeric', month: 'short' }),
  date: f({ day: 'numeric', month: 'short' }), dateYear: f({ day: 'numeric', month: 'short', year: 'numeric' }), weekday: f({ weekday: 'short' }), month: f({ day: 'numeric', month: 'long' }),
};
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const time = (d) => FMT.time.format(d);
export const longDay = (d) => FMT.day.format(d);
export const shortDay = (d) => FMT.short.format(d);
export const weekday = (d) => FMT.weekday.format(d).replace('.', '');
export const dateTime = (d) => `${sameYear(d) ? FMT.date.format(d) : FMT.dateYear.format(d)}, ${time(d)}`;
export const dateOnly = (d) => (sameYear(d) ? FMT.date.format(d) : FMT.dateYear.format(d));
const sameYear = (d) => d.getFullYear() === new Date().getFullYear();

export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** Whole days between two dates; summer time changes do not matter. */
export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 86400000);
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const monday = (d) => addDays(d, -((d.getDay() + 6) % 7));
export const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function dayTitle(d, now = new Date()) {
  const n = daysBetween(now, d);
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  return cap(d.getFullYear() === now.getFullYear() ? FMT.day.format(d) : FMT.dayYear.format(d));
}

export function countdown(d, now = new Date()) {
  const n = daysBetween(now, d);
  return n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : n > 1 ? `Dans ${n} jours` : n === -1 ? 'Hier' : `Il y a ${-n} jours`;
}

/** "dans 3 h", "il y a 5 min". */
export function relative(d, now = new Date()) {
  const s = (d - now) / 1000, a = Math.abs(s);
  if (a < 60) return s < 0 ? "à l'instant" : 'dans un instant';
  const t = a < 3600 ? `${Math.round(a / 60)} min` : a < 86400 ? `${Math.round(a / 3600)} h` : null;
  if (t) return s < 0 ? `il y a ${t}` : `dans ${t}`;
  const n = Math.abs(daysBetween(now, d)) || 1, w = n < 14 ? `${n} jour${n > 1 ? 's' : ''}` : n < 60 ? `${Math.round(n / 7)} semaines` : `${Math.round(n / 30)} mois`;
  return s < 0 ? `il y a ${w}` : `dans ${w}`;
}

export function weekTitle(start) {
  const end = addDays(start, 6);
  return `${start.getMonth() === end.getMonth() ? start.getDate() : FMT.month.format(start)} – ${FMT.month.format(end)} ${end.getFullYear()}`;
}
