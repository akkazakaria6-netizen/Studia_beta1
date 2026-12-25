import { h, button, empty, spinner } from './dom.js';
import { icon } from './icons.js';
import { app, course, colors, art, themeArt, local, setLocal, panel, closePanel, call, act, go } from './app.js';
import { groupsPanel } from './panels.js';
import { addDays, monday, weekTitle, weekday, time, longDay, dayTitle, countdown, startOfDay, cap, relative } from '../commun/dates.js';

const hour = (d) => d.getHours() + d.getMinutes() / 60;

/** Places lessons that overlap side by side. */
export function arrange(list) {
  const out = [];
  let group = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map((g) => g.col)) + 1; for (const g of group) out.push({ ...g, of: n }); group = []; };
  for (const l of [...list].sort((a, b) => a.from - b.from || b.to - a.to)) {
    if (group.length && +l.from >= end) close();
    if (!group.length) end = -1;
    let col = 0;
    while (group.some((g) => g.col === col && g.l.to > l.from)) col++;
    group.push({ l, col }); end = Math.max(end, +l.to);
  }
  if (group.length) close();
  return out;
}

export function timetable() {
  const s = app.state, tab = local('timetable.tab', 'week');
  if (!s.groups.length) return { title: 'Horaire', node: h('div.wrap', empty(themeArt('balance'), 'Ajoute ton horaire', `L'horaire de ${app.school.short} est public : choisis ton groupe, et tes cours, tes locaux et tes examens arrivent tout seuls.`, button('btn.primary', 'users', 'Choisir mon groupe', groupsPanel))) };
  const lessons = s.lessons.map((l) => ({ ...l, from: new Date(l.start), to: new Date(l.end ?? l.start) })), exams = lessons.filter((l) => l.exam && l.to > Date.now());
  const seg = h('div.seg', [['week', 'Semaine'], ['exams', `Examens${exams.length ? ` (${exams.length})` : ''}`]].map(([k, t]) => h('button', { class: tab === k && 'on', onclick: () => setLocal('timetable.tab', k) }, t)));
  const top = h('div.btns', seg, h('span.grow'), s.timetableAt && h('span.small.muted', `Mis à jour ${relative(new Date(s.timetableAt))}`), h('button.chip', { onclick: groupsPanel, title: 'Changer de groupe' }, icon('users'), s.groups.length > 2 ? `${s.groups.length} groupes` : s.groups.join(', ')), button('round', 'update', "Actualiser l'horaire", () => act(() => call('refreshTimetable'))));
  const error = s.timetableError && h('div.warn', icon('warn'), s.timetableError);
  return { title: 'Horaire', node: h('div.wrap', { vars: { gap: '16px' } }, top, error, !s.timetableAt && !error ? spinner('Ton horaire arrive…') : tab === 'exams' ? examList(exams) : week(lessons)) };
}

function examList(exams) {
  if (!exams.length) return empty(themeArt('book'), "Pas d'examen annoncé", "Ils apparaîtront ici dès que l'école les publie dans l'horaire.");
  return h('div', [...Map.groupBy(exams, (l) => +startOfDay(l.from))].map(([d, list]) => h('section', { vars: { 'margin-bottom': '20px' } }, h('div.head', h('h2', dayTitle(new Date(d))), h('span.muted', countdown(new Date(d)))), h('div.card.lines', list.map((l) => { const c = course(l.course); return h('button.line', { vars: c ? colors(c) : {}, onclick: () => details(l) }, h('b.nowrap', `${time(l.from)} – ${time(l.to)}`), h('span.mark'), h('span.grow', h('div', l.title), h('div.small.muted', [l.name, l.rooms.length > 3 ? `${l.rooms.length} locaux` : l.rooms.join(', ')].filter(Boolean).join(' · '))), c && h('img', { src: art(c), alt: '', width: 46, height: 46 })); })))));
}

function week(lessons) {
  const now = new Date(), start = new Date(local('timetable.week', +monday(now.getDay() === 0 || (now.getDay() === 6 && !lessons.some((l) => l.to > now && l.from < addDays(startOfDay(now), 1))) ? addDays(now, 2) : now)));
  const move = (d) => setLocal('timetable.week', +d), end = addDays(start, 7), mine = lessons.filter((l) => l.to >= start && l.from < end), timed = mine.filter((l) => !l.allDay && !l.off), days = timed.some((l) => l.from.getDay() === 0) ? 7 : timed.some((l) => l.from.getDay() === 6) ? 6 : 5;
  const from = Math.min(8, ...timed.map((l) => Math.floor(hour(l.from)))), until = Math.max(18, ...timed.map((l) => Math.ceil(hour(l.to) || 24))), off = (d) => mine.find((l) => l.off && startOfDay(l.from) <= d && (l.allDay ? +startOfDay(l.from) === +d : l.to > d));
  const bar = h('div.btns', h('h2.grow', weekTitle(start)), button('btn', null, "Aujourd'hui", () => move(monday(new Date())), { disabled: +start === +monday(now) }), button('round', 'back', 'Semaine précédente', () => move(addDays(start, -7))), button('round', 'next', 'Semaine suivante', () => move(addDays(start, 7))));
  if (!timed.length) {
    const holiday = [...new Set(mine.filter((l) => l.off).map((l) => l.name || l.title))].slice(0, 3).join(' · '), next = lessons.find((l) => !l.off && !l.allDay && l.from >= end);
    return [bar, h('div.card', empty(themeArt('balance'), 'Rien cette semaine', holiday, next && button('btn', null, `Voir la semaine du ${weekTitle(monday(next.from)).split(' – ')[0]} ${monday(next.from).getMonth() === addDays(monday(next.from), 6).getMonth() ? new Intl.DateTimeFormat('fr-BE', { month: 'long' }).format(next.from) : ''}`.trim(), () => move(monday(next.from)))))];
  }
  return [bar, h('div.card.week', { vars: { '--days': days, '--hours': until - from } }, h('div.dh.corner'), Array.from({ length: days }, (_, i) => { const d = addDays(start, i), o = off(d); return h('div.dh', { class: +d === +startOfDay(now) && 'now' }, cap(weekday(d)), h('b', d.getDate()), o && h('div.off.clip', { title: o.name || o.title }, o.name || o.title)); }),
    h('div.hours', Array.from({ length: until - from - 1 }, (_, i) => h('span', { vars: { top: `${(i + 1) * 52}px` } }, `${from + i + 1} h`))),
    Array.from({ length: days }, (_, i) => { const d = addDays(start, i); return h('div.col', arrange(timed.filter((l) => +startOfDay(l.from) === +d)).map(({ l, col, of }) => { const c = course(l.course), len = (l.to - l.from) / 36e5; return h('button.les', { class: l.exam && 'exam', title: `${l.title}\n${time(l.from)} – ${time(l.to)}${l.rooms.length ? `\n${l.rooms.join(', ')}` : ''}`, vars: { ...(c ? colors(c) : { '--p0': 'var(--c2)', '--p1': 'var(--c0)' }), '--x': col / of, '--w': 1 / of, '--y': hour(l.from) - from, '--h': Math.max(0.5, len) }, onclick: () => details(l) }, h('b', { class: len < 1.6 ? 'clip' : 'clip2' }, l.title), h('span', `${time(l.from)}${l.rooms[0] ? ` · ${l.rooms[0]}` : ''}`)); }), +d === +startOfDay(now) && hour(now) > from && hour(now) < until && h('div.nowline', { vars: { top: `${(hour(now) - from) * 52}px` } })); }))];
}

function details(l) {
  const c = course(l.course), fact = (k, v) => v && [h('dt', k), h('dd', v)];
  panel(h('div.pan', h('div', h('div.small.strong.muted', l.exam ? 'EXAMEN' : l.codes[0] ?? ''), h('h1', l.title)), h('dl.facts', fact('Quand', `${cap(longDay(l.from))}, ${time(l.from)} – ${time(l.to)}`), fact('Type', !l.parts && l.name), l.parts ? l.parts.map((p) => fact(p.name || 'Local', p.rooms.join(', ') || 'Local pas encore annoncé')) : fact(l.rooms.length > 1 ? 'Locaux' : 'Local', l.rooms.join(', ')), fact('Site', l.site), fact('Groupes', l.groups.join(', ')), fact('Codes', l.codes.length > 1 && l.codes.join(', ')), fact('Note', l.note && h('span', { vars: { 'white-space': 'pre-line' } }, l.note))),
    h('div.foot', c && button('btn', 'grid', 'Ouvrir le cours', () => { closePanel(); go({ page: 'course', id: c.id }); }), button('btn.primary', null, 'Fermer', closePanel))));
}
