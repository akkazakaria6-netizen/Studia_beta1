import { h, button, empty, spinner, rich } from './dom.js';
import { icon, moduleStyle } from './icons.js';
import { app, call, course, colors, art, themeArt, local, setLocal, field, go, push, openURL, openModule, openFile, openAttachment, act, toast, menu, isFile, findModule, loadFiles, paintFiles, keyOf, setPrefs, render } from './app.js';
import { groupsPanel } from './panels.js';
import { timetable } from './timetable.js';
import { decode, plain, matches, plural, size, extension } from '../commun/text.js';
import { time, longDay, shortDay, dateTime, dateOnly, dayTitle, countdown, relative, startOfDay, cap } from '../commun/dates.js';

export const titleOf = (m) => decode(m.name);
const visible = () => app.state.courses.filter((c) => !c.hidden);
const isNews = (c, id) => c.fresh.includes(id) || c.updated.includes(id);

/** What changed, most active courses first. */
function news() {
  return visible().flatMap((c) => [...c.fresh, ...c.updated].map((id) => ({ course: c, module: (app.contents.get(c.id) ?? []).flatMap((s) => s.modules).find((m) => m.id === id) }))).filter((n) => n.module);
}
const lessonsNow = () => app.state.lessons.map((l) => ({ ...l, from: new Date(l.start), to: l.end ? new Date(l.end) : null }));
const head = (title, action, run) => h('div.head', h('h2', title), action && button('linkish', null, action, run));
const warning = () => app.state.warning && h('div.warn', icon('warn'), app.state.warning);

// Home

function home() {
  const s = app.state, now = new Date(), all = lessonsNow(), today = all.filter((l) => !l.off && !l.allDay && startOfDay(l.from) <= now && +startOfDay(l.from) === +startOfDay(now) && l.to > now);
  const exams = all.filter((l) => l.exam && l.from > now && l.from - now < 75 * 864e5), next = today[0] ?? exams[0];
  const current = visible().filter((c) => c.status === 'current'), recent = [...current].sort((a, b) => b.lastaccess - a.lastaccess).slice(0, 4), items = news();
  const upcoming = s.events.filter((e) => e.timesort * 1000 > now), week = upcoming.filter((e) => e.timesort * 1000 < +now + 7 * 864e5);
  const stat = (n, text, ic, tint, run) => h('button.card.stat.lift', { class: `t-${tint}`, onclick: run }, h('span.box', icon(ic)), h('span', h('b', n), h('span.muted', text)));
  const hero = h('section.hero', h('div.grow', h('div', cap(longDay(now))), h('h1', `${now.getHours() < 5 || now.getHours() >= 18 ? 'Bonsoir' : 'Bonjour'}${s.site?.firstname ? `, ${s.site.firstname}` : ''}`), h('p', sentence(next, now)),
    h('div.btns', button('btn.solid', 'calendar', s.groups.length ? 'Mon horaire' : 'Ajouter mon horaire', s.groups.length ? () => go({ page: 'timetable' }) : groupsPanel), exams.length > 0 && button('btn', 'cap', 'Mes examens', () => { app.ui.set('timetable.tab', 'exams'); go({ page: 'timetable' }); }))),
    h('img.art', { src: `art/theme-book-${app.prefs.palette}.png`, alt: '' }));
  hero.addEventListener('pointermove', (e) => { const r = hero.getBoundingClientRect(); hero.style.setProperty('--mx', ((e.clientX - r.x) / r.width * 2 - 1).toFixed(2)); hero.style.setProperty('--my', ((e.clientY - r.y) / r.height * 2 - 1).toFixed(2)); });
  hero.addEventListener('pointerleave', () => { hero.style.removeProperty('--mx'); hero.style.removeProperty('--my'); });
  return { title: 'Accueil', node: h('div.wrap', warning(), hero,
    h('div.stats', stat(current.length, current.length > 1 ? 'cours actifs' : 'cours actif', 'grid', 'purple', () => go({ page: 'courses' })), stat(week.length, 'à rendre cette semaine', 'clock', 'orange', () => go({ page: 'deadlines' })), stat(items.length, items.length > 1 ? 'nouveautés' : 'nouveauté', 'spark', 'pink', () => go({ page: 'news' }))),
    today.length > 0 && h('section', head("Aujourd'hui", 'Mon horaire', () => go({ page: 'timetable' })), h('div.card.lines', today.map((l) => lessonLine(l, now)))),
    exams.length > 0 && h('section', head('Examens', 'Tout voir', () => { app.ui.set('timetable.tab', 'exams'); go({ page: 'timetable' }); }), h('div.scroller', exams.slice(0, 12).map(examCard))),
    recent.length > 0 && h('section', head('Reprendre', 'Tous les cours', () => go({ page: 'courses' })), h('div.tiles', recent.map(tile))),
    !current.length && (s.syncing ? spinner('Tes cours arrivent…') : empty(themeArt('book'), 'Pas encore de cours', `Tes cours de ${app.school.portal} apparaîtront ici dès que tu y es inscrit.`)),
    h('div.two', h('section', head('Prochaines échéances', upcoming.length > 5 && 'Tout voir', () => go({ page: 'deadlines' })), h('div.card.lines', upcoming.length ? upcoming.slice(0, 5).map((e) => eventLine(e)) : h('div.empty', 'Aucune échéance à venir.'))),
      h('section', head('Nouveautés', items.length > 6 && 'Tout voir', () => go({ page: 'news' })), h('div.card.lines', items.length ? items.slice(0, 6).map((n) => moduleRow(n.module, n.course, { withCourse: true })) : h('div.empty', 'Rien de nouveau dans tes cours.')))) ) };
}

function sentence(l, now) {
  if (!l) return app.state.groups.length ? 'Rien de prévu : profites-en pour avancer à ton rythme.' : 'Tes cours et tes documents, au même endroit.';
  const room = l.rooms.length ? `, ${l.rooms[0]}` : '';
  if (+startOfDay(l.from) === +startOfDay(now)) return l.from <= now ? `En ce moment : ${l.title}, jusqu'à ${time(l.to)}` : `Aujourd'hui à ${time(l.from)} : ${l.title}${room}`;
  return `Prochain examen : ${l.title}, ${longDay(l.from)} à ${time(l.from)}`;
}

export const openLesson = (l) => { if (l.course && course(l.course)) go({ page: 'course', id: l.course }); else go({ page: 'timetable' }); };
const lessonLine = (l, now) => h('button.line', { vars: colors(course(l.course)), onclick: () => openLesson(l) }, h('b.nowrap', time(l.from)), h('span.mark'), h('span.grow', h('div.clip', l.title), h('div.small.muted.clip', [l.name, l.rooms.join(', '), `jusqu'à ${time(l.to)}`].filter(Boolean).join(' · '))), l.from <= now && h('span.fresh', 'EN COURS'));
export function examCard(l) {
  const c = course(l.course);
  return h('button.card.exam.lift', { vars: c ? colors(c) : { '--p0': 'var(--c2)', '--p1': 'var(--c0)' }, onclick: () => openLesson(l) }, h('span.top', h('span.pill', countdown(l.from)), h('img', { src: c ? art(c) : themeArt('book'), alt: '' })), h('b.clip2', l.title), h('span.small.muted', `${cap(shortDay(l.from))} · ${time(l.from)} – ${time(l.to)}`), h('span.small.muted.clip', [l.name, l.rooms.length > 2 ? `${l.rooms.length} locaux` : l.rooms.join(', ')].filter(Boolean).join(' · ') || 'Examen'));
}

// Courses

const tile = (c) => { const n = c.fresh.length + c.updated.length; return h('button.card.tile.lift', { vars: colors(c), onclick: () => go({ page: 'course', id: c.id }) }, h('div.art', c.code && h('span.code', c.code), h('img', { src: art(c), alt: '', loading: 'lazy' })), h('div.txt', h('b', c.title), h('div.btns.small.muted', h('span.grow', c.year ?? ''), n > 0 && h('span.count', plural(n, 'nouveauté')), c.favourite && h('span.round.on', { class: 'soon' }, icon('star'))))); };
const FILTERS = [['current', 'En cours', (c) => c.status === 'current' && !c.hidden], ['future', 'À venir', (c) => c.status === 'future' && !c.hidden], ['past', 'Passés', (c) => c.status === 'past' && !c.hidden], ['favourite', 'Favoris', (c) => c.favourite && !c.hidden], ['hidden', 'Masqués', (c) => c.hidden], ['all', 'Tous', (c) => !c.hidden]];
const SORTS = { name: ['Nom du cours', (a, b) => a.title.localeCompare(b.title, 'fr')], code: ['Code', (a, b) => a.code.localeCompare(b.code)], recent: ['Dernier accès', (a, b) => b.lastaccess - a.lastaccess] };

function courses() {
  const all = app.state.courses, f = FILTERS.find((x) => x[0] === (app.prefs.filter ?? 'current')) ?? FILTERS[0], q = local('courses.q', ''), year = local('courses.year', null), sort = SORTS[app.prefs.sort] ? app.prefs.sort : 'name', grid = app.prefs.grid !== false;
  const years = [...new Set(all.map((c) => c.year).filter(Boolean))].sort().reverse(), shown = all.filter(f[2]).filter((c) => !year || c.year === year).filter((c) => matches(`${c.title} ${c.code}`, q)).sort(SORTS[sort][1]);
  const set = async (x) => { await setPrefs(x); render(); };
  return { title: 'Mes cours', tools: h('label.find', icon('search'), field('courses', 'Filtrer tes cours', (v) => setLocal('courses.q', v))), node: h('div.wrap', warning(),
    h('div.btns', h('div.chips.grow', FILTERS.filter((x) => x === f || x[0] === 'all' || all.some(x[2])).map((x) => h('button.chip', { class: x === f && 'on', onclick: () => set({ filter: x[0] }) }, x[1], h('small', all.filter(x[2]).length)))),
      years.length > 1 && h('button.chip', { class: year && 'on', onclick: (e) => menu(e.currentTarget, [{ text: 'Toutes les années', run: () => setLocal('courses.year', null) }, ...years.map((y) => ({ text: y, run: () => setLocal('courses.year', y) }))]) }, year ?? 'Année', icon('down')),
      h('button.chip', { onclick: (e) => menu(e.currentTarget, Object.entries(SORTS).map(([k, v]) => ({ text: v[0], run: () => set({ sort: k }) }))) }, SORTS[sort][0], icon('down')), button('round', grid ? 'list' : 'grid', grid ? 'Afficher en liste' : 'Afficher en grille', () => set({ grid: !grid }))),
    shown.length ? grid ? h('div.tiles', shown.map(tile)) : h('div.card.lines', shown.map((c) => h('button.line', { vars: colors(c), onclick: () => go({ page: 'course', id: c.id }) }, h('span.tag', c.initials), h('span.grow', h('div.clip', c.title), h('div.small.muted', [c.code, c.year].filter(Boolean).join(' · '))), c.favourite && icon('star', 'soon'), icon('next', 'muted'))))
      : app.state.syncing ? spinner('Tes cours arrivent…') : empty(themeArt('balance'), 'Aucun cours ici', q ? 'Essaie un autre mot.' : 'Choisis un autre filtre.')) };
}

function coursePage(r) {
  const c = course(r.id), sections = app.contents.get(c.id), q = local(`q${c.id}`, ''), now = new Date(), mine = lessonsNow().filter((l) => l.course === c.id && l.to > now && !l.off);
  const exam = mine.find((l) => l.exam), lesson = mine.find((l) => !l.exam), n = c.fresh.length + c.updated.length, refreshing = app.state.refreshing.includes(c.id);
  const chip = (l, strong) => l && h('button.chip', { class: strong && 'strong', onclick: () => { app.ui.set('timetable.tab', strong ? 'exams' : 'week'); go({ page: 'timetable' }); } }, icon(strong ? 'cap' : 'calendar'), `${strong ? 'Examen' : 'Prochain cours'} : ${shortDay(l.from)} à ${time(l.from)}${!strong && l.rooms[0] ? `, ${l.rooms[0]}` : ''}`);
  // Moodle repeats a sub-section: once as an element, once as a section of its own.
  const children = new Map((sections ?? []).filter((s) => s.component === 'mod_subsection').map((s) => [s.itemid, s])), hit = (m) => matches(`${decode(m.name)} ${m.files.map((f) => f.filename).join(' ')} ${m.modname === 'label' ? plain(m.description) : ''}`, q);
  const inside = (s) => s.modules.filter((m) => m.visible).map((m) => (m.modname === 'subsection' ? { sub: children.get(m.instance), m } : { m })).filter((x) => (x.sub ? inside(x.sub).length || (!q && plain(x.sub.summary)) : x.m.modname !== 'subsection' && hit(x.m)));
  const draw = (list) => list.map((x) => (x.sub ? h('div.sub', h('h4', decode(x.sub.name)), !q && folded(x.sub.summary, `s${x.sub.id}`), draw(inside(x.sub))) : moduleRow(x.m, c)));
  const shown = (sections ?? []).filter((s) => s.component !== 'mod_subsection').map((s) => ({ s, list: inside(s) })).filter((x) => x.list.length || (!q && plain(x.s.summary)));
  return { title: c.code || c.title, tools: h('label.find', icon('search'), field(`course${c.id}`, 'Chercher dans ce cours', (v) => setLocal(`q${c.id}`, v))), after: paintFiles, node: h('div.wrap',
    h('section.title', { vars: colors(c) }, h('div.grow', h('div.muted.strong', [c.code, c.year].filter(Boolean).join(' · ')), h('h1', c.title), h('div.chips', chip(exam, true), chip(lesson, false))), h('img', { src: art(c), alt: '' })),
    h('div.btns', h('button.btn.primary', { data: { bulk: c.id }, onclick: () => downloadAll(c.id) }, icon('download'), h('span', 'Tout télécharger')), button('btn', 'chart', 'Mes notes', () => push({ page: 'grades', course: c.id })), button('btn', 'globe', `Page ${app.school.portal}`, () => push({ page: 'web', url: c.url, title: c.title, course: c.id })),
      button(`round${c.favourite ? '.on.soon' : ''}`, 'star', c.favourite ? 'Retirer des favoris' : 'Ajouter aux favoris', () => act(() => call('favourite', c.id))), refreshing ? h('span.spin') : button('round', 'update', 'Actualiser ce cours', () => call('refreshCourse', c.id, true)), h('span.grow'), n > 0 && button('linkish', null, 'Tout marquer comme vu', () => call('markSeen', c.id))),
    shown.map(({ s, list }) => h('section.card.part', h('h3', decode(s.name)), !q && folded(s.summary, `s${s.id}`), draw(list))),
    !shown.length && (q ? empty(themeArt('balance'), 'Rien trouvé', `Aucun élément de ce cours ne contient « ${q} ».`) : !sections && (refreshing || app.state.syncing) ? spinner('Chargement du cours…') : app.state.failed[c.id] ? empty(themeArt('torus'), "Ce cours n'a pas pu se charger", app.state.failed[c.id], button('btn.primary', null, 'Réessayer', () => call('refreshCourse', c.id, true))) : empty(themeArt('book'), 'Pas encore de contenu', "Ton prof n'a encore rien publié ici."))) };
}
coursePage.enter = (r) => { call('refreshCourse', r.id); loadFiles(r.id); };

async function downloadAll(id) {
  if (app.bulk[id] !== undefined) return call('stopAll', id);
  const r = await act(() => call('downloadAll', id));
  if (r) toast(r.total === 0 ? 'Tous les fichiers de ce cours sont déjà sur ton PC.' : r.stopped ? `Arrêté : ${plural(r.done, 'fichier')} sur ${r.total}.` : r.failed ? `${plural(r.done, 'fichier')} sur ${r.total}. ${plural(r.failed, 'téléchargement')} ${r.failed > 1 ? 'ont' : 'a'} échoué.` : `${plural(r.done, 'fichier')} sur ton PC.`, r.failed > 0);
}

/** A teacher's text, folded when long. */
function folded(html, key) {
  const text = plain(html);
  if (!text && !/<(img|iframe|video)/i.test(html ?? '')) return null;
  const long = text.length > 420 || text.split('\n').length > 7, open = local(`fold${key}`, false), box = rich(html, openURL);
  if (long && !open) box.classList.add('fold');
  return h('div', box, long && button('linkish.small', null, open ? 'Réduire' : 'Lire la suite', () => setLocal(`fold${key}`, !open)));
}

const LABEL = { assign: 'Devoir', quiz: 'Test', forum: 'Forum', questionnaire: 'Questionnaire', feedback: 'Questionnaire', survey: 'Questionnaire', choice: 'Sondage', page: 'Page', book: 'Livre', lesson: 'Leçon', h5pactivity: 'Activité', hvp: 'Activité', wiki: 'Wiki', glossary: 'Glossaire', workshop: 'Atelier' };
const fileInfo = (f) => [extension(f.filename).toUpperCase(), size(f.filesize)].filter(Boolean).join(' · ');
const fileState = (m, i) => h('span', { data: { file: keyOf(m.files[i]), id: `${m.id}-${i}` }, class: 'state' });

function moduleRow(m, c, { withCourse = false } = {}) {
  if (m.modname === 'label') { const t = folded(m.description, `l${m.id}`); return t && h('div', { class: 'label' }, t); }
  const file = isFile(m), [ic, tint] = moduleStyle(m, file ? extension(m.files[0].filename) : ''), folder = m.modname === 'folder', open = folder && local(`open${m.id}`, false), marked = app.state.bookmarks.includes(m.id), fresh = c.fresh.includes(m.id);
  let host = ''; if (m.modname === 'url' && m.link) try { host = new URL(m.link).host; } catch { /* odd link */ }
  const sub = [withCourse && c.title, file ? fileInfo(m.files[0]) : folder ? plural(m.files.length, 'fichier') : host || LABEL[m.modname]].filter(Boolean).join(' · ');
  const run = () => { if (folder && !withCourse) { setLocal(`open${m.id}`, !open); if (isNews(c, m.id)) call('markSeen', c.id, m.id); } else openModule(m, c.id); };
  return h('div', h('div.item', h('button.line', { onclick: run, oncontextmenu: (e) => { e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, [file && { icon: 'folder', text: 'Afficher dans le dossier', run: () => act(() => call('revealFile', m.id, 0)) }, m.url && { icon: 'globe', text: `Ouvrir la page ${app.school.portal}`, run: () => push({ page: 'web', url: m.url, title: titleOf(m), course: c.id }) }, { icon: 'bookmark', text: marked ? 'Retirer des signets' : 'Ajouter aux signets', run: () => call('bookmark', m.id) }]); } },
    h('span.ic', { class: `t-${tint}` }, icon(ic)), h('span.grow', h('span.btns', h('span.clip2', titleOf(m)), isNews(c, m.id) && h('span.fresh', fresh ? 'NOUVEAU' : 'MIS À JOUR')), sub && h('div.small.muted.clip', sub)), file ? fileState(m, 0) : icon('next', `muted turn ${open ? 'open' : ''}`)),
    button(`round${marked ? '.on' : ''}`, 'bookmark', marked ? 'Retirer des signets' : 'Ajouter aux signets', () => call('bookmark', m.id))),
    open && h('div.files', fileList(m)));
}
const fileList = (m) => m.files.map((f, i) => { const dir = (f.filepath ?? '/').replace(/^\/|\/$/g, ''); return h('button.line', { onclick: () => openFile(m, i) }, icon('doc', 'muted'), h('span.grow.clip', dir ? `${dir}/${f.filename}` : f.filename), h('span.small.muted', size(f.filesize)), fileState(m, i)); });

// Deadlines, news, bookmarks

function eventLine(e, timeOnly = false) {
  const d = new Date(e.timesort * 1000), c = course(e.course), late = d < Date.now();
  return h('button.line', { vars: colors(c), onclick: () => (e.url ? openURL(e.url, decode(e.name)) : c ? go({ page: 'course', id: c.id }) : toast("Cette échéance n'a pas de lien.")) }, h('span.mark'), h('span.grow', h('div.clip2', decode(e.name)), h('div.small.muted.clip', c?.title ?? decode(e.courseName))), h('span.nowrap', { vars: { 'text-align': 'right' } }, h('div', timeOnly ? time(d) : dateTime(d)), h('div.small', { class: late ? 'late' : d - Date.now() < 864e5 ? 'soon' : 'muted' }, relative(d))));
}

function deadlines() {
  const tab = local('due.tab', 'next'), now = Date.now() / 1000, list = app.state.events.filter((e) => (tab === 'past' ? e.timesort < now : e.timesort >= now && (tab === 'next' || e.timesort < now + 7 * 86400))), days = Map.groupBy(list, (e) => +startOfDay(new Date(e.timesort * 1000)));
  return { title: 'Échéances', node: h('div.wrap', h('div', h('div.seg', [['next', 'À venir'], ['week', '7 prochains jours'], ['past', 'Passées récemment']].map(([k, t]) => h('button', { class: tab === k && 'on', onclick: () => setLocal('due.tab', k) }, t)))), warning(),
    [...days].map(([d, l]) => h('section', head(dayTitle(new Date(d))), h('div.card.lines', l.map((e) => eventLine(e, true))))), !list.length && empty(themeArt('balance'), 'Aucune échéance', 'Aucun devoir ni test pour cette période.')) };
}

const byCourse = (list) => [...Map.groupBy(list, (n) => n.course.id).values()];
const groupCard = (l, more) => h('section.card', h('div.btns', { vars: { 'margin-bottom': '8px' } }, h('span.tag', { vars: colors(l[0].course) }, l[0].course.initials), h('h3.grow.clip', l[0].course.title), more), l.map((n) => moduleRow(n.module, n.course)));

function newsPage() {
  const list = news();
  return { title: 'Nouveautés', after: paintFiles, node: h('div.wrap.narrow', byCourse(list).map((l) => groupCard(l, button('linkish.small', null, 'Marquer comme vu', () => call('markSeen', l[0].course.id)))), !list.length && empty(themeArt('bubble'), 'Tu es à jour', 'Les nouveaux documents, et ceux que tes profs modifient, apparaîtront ici.')) };
}
newsPage.enter = () => { for (const id of new Set(news().map((n) => n.course.id))) loadFiles(id); };

function bookmarks() {
  const list = app.state.bookmarks.map((id) => findModule(id)).filter(Boolean).map((x) => ({ course: course(x.course), module: x.module })).filter((x) => x.course);
  return { title: 'Signets', after: paintFiles, node: h('div.wrap.narrow', byCourse(list).map((l) => groupCard(l)), !list.length && empty(themeArt('book'), 'Aucun signet', "Clique sur l'icône signet à côté d'un document pour le garder sous la main.")) };
}
bookmarks.enter = () => { for (const x of app.state.bookmarks.map(findModule)) if (x) loadFiles(x.course); };

// Elements of a course

/** Shows what is remembered at once, then the fresh answer. */
async function load(key, ask) {
  if (!app.ui.has(key)) { const m = await call('remembered', key); if (m) setLocal(key, { data: m }); }
  try { setLocal(key, { data: await ask() }); } catch (e) { if (!app.ui.get(key)?.data) setLocal(key, { error: e.message }); }
}
const waiting = (x) => (x?.error ? empty(themeArt('torus'), "Ça n'a pas pu se charger", x.error) : spinner('Chargement…'));
const attachments = (c, list) => list.length > 0 && h('div', list.map((f) => h('button.line', { onclick: () => openAttachment(c, f) }, h('span.ic', { class: `t-${moduleStyle({ modname: 'resource' }, extension(f.filename))[1]}` }, icon(moduleStyle({ modname: 'resource' }, extension(f.filename))[0])), h('span.grow', h('div.clip', f.filename), h('div.small.muted', fileInfo(f))), icon('download', 'muted'))));

function modulePage(r) {
  const m = findModule(r.module)?.module, c = course(r.course);
  if (!m) return { title: '', node: empty(themeArt('torus'), 'Élément introuvable', 'Il a peut-être été retiré. Synchronise pour mettre à jour.') };
  const key = keyFor(m), x = app.ui.get(key), title = titleOf(m), online = button('btn', 'globe', `Page ${app.school.portal}`, () => push({ page: 'web', url: m.url, title, course: c.id }));
  if (m.modname === 'folder') return { title, after: paintFiles, node: h('div.wrap.narrow', h('h1', title), folded(m.description, `d${m.id}`), h('div.card.lines', fileList(m))) };
  if (!x?.data) return { title, tools: online, node: waiting(x) };
  if (m.modname === 'forum') return { title, tools: button('btn', 'edit', 'Écrire', () => push({ page: 'web', url: m.url, title, course: c.id })), node: h('div.wrap.narrow', { vars: { gap: '12px' } }, x.data.map((d) => h('button.card.lift', { onclick: () => push({ page: 'discussion', id: d.id, title: decode(d.title), course: c.id }) }, h('div.btns', d.pinned && icon('pin', 'soon'), h('b.grow', decode(d.title)), d.replies > 0 && h('span.small.muted.btns', icon('reply'), d.replies)), h('div.small.muted', `${d.author} · ${dateOnly(new Date(d.date * 1000))}`), h('div.muted.clip2', plain(d.message)))), !x.data.length && empty(themeArt('bubble'), 'Aucune discussion', "Personne n'a encore écrit ici.")) };
  if (m.modname === 'page') return { title, tools: online, node: h('div.wrap.narrow', h('h1', title), h('div.card', rich(x.data || '<p>Page vide.</p>', openURL))) };
  return assignment(x.data, m, c, title);
}
const keyFor = (m) => (m.modname === 'assign' ? `assign-${m.id}` : m.modname === 'forum' ? `forum-${m.instance}` : `page-${m.id}`);
modulePage.enter = (r) => {
  const m = findModule(r.module)?.module;
  if (!m) return;
  if (m.modname === 'assign') load(keyFor(m), () => call('assignment', r.course, m.id));
  if (m.modname === 'forum') load(keyFor(m), () => call('forum', m.instance));
  if (m.modname === 'page') load(keyFor(m), () => call('page', r.course, m.id));
  if (m.modname === 'folder') loadFiles(r.course);
};

function assignment(a, m, c, title) {
  const s = a.submission, due = s?.extension || a.due, d = due && new Date(due * 1000), sent = s?.status === 'submitted', fact = (k, v) => v && [h('dt', k), h('dd', v)], grade = plain(s?.grade);
  return { title, node: h('div.wrap.narrow', h('h1', title),
    h('section.card.post', h('dl.facts', fact('À rendre', d ? h('span', `${cap(longDay(d))} à ${time(d)} `, h('b', { class: d < Date.now() ? (sent ? 'muted' : 'late') : d - Date.now() < 2 * 864e5 ? 'soon' : 'muted' }, `(${relative(d)})`)) : 'Pas de date limite'), a.cutoff > due && fact('Dernier délai', dateTime(new Date(a.cutoff * 1000))),
      fact('Remise', a.statusError ? `Statut indisponible. ${a.statusError}` : !s ? 'Rien à remettre en ligne' : h('b', { class: sent ? '' : 'soon' }, sent ? (s.team ? 'Remis par ton groupe' : 'Remis') : s.status === 'draft' ? 'Brouillon, pas encore remis' : 'Pas encore remis')), s?.modified > 0 && s.status !== 'new' && fact('Modifié', dateTime(new Date(s.modified * 1000))), fact('Note', grade ? h('b', grade) : s?.graded ? 'Évalué' : null)),
      s && h('div.btns', button('btn.primary', 'assign', s.canEdit && !sent ? 'Remettre mon travail' : 'Voir la remise', () => push({ page: 'web', url: m.url, title, course: c.id })), h('span.small.muted', `La remise se fait sur la page de ${app.school.portal}, dans l'app.`))),
    s && (s.files.length > 0 || s.texts.length > 0) && h('section.card', h('h3', s.team ? 'Remise du groupe' : 'Ta remise'), attachments(c.id, s.files), s.texts.map((t) => rich(t, openURL))),
    s && (s.comments.some(plain) || s.feedbackFiles.length > 0) && h('section.card.post', h('h3', 'Commentaires du prof'), s.comments.filter(plain).map((t) => rich(t, openURL)), attachments(c.id, s.feedbackFiles)),
    (plain(a.intro) || a.files.length > 0) && h('section.card.post', h('h3', 'Consignes'), plain(a.intro) && rich(a.intro, openURL), attachments(c.id, a.files))) };
}

function discussion(r) {
  const x = app.ui.get(`posts-${r.id}`);
  return { title: r.title, node: !x?.data ? waiting(x) : h('div.wrap.narrow', { vars: { gap: '14px' } }, h('h1', r.title), x.data.map((p) => h('section.card.post', h('div.who', h('span.face.soft', (p.author || '?')[0].toUpperCase()), h('div', h('div.strong', p.author), h('div.small.muted', dateTime(new Date(p.date * 1000))))), rich(p.message, openURL), attachments(r.course, p.files)))) };
}
discussion.enter = (r) => load(`posts-${r.id}`, () => call('discussion', r.id));

function grades(r) {
  const c = course(r.course), x = app.ui.get(`grades-${c.id}`), value = (g) => { const t = plain(g.text); return g.grade === null && (!t || t === '-') ? h('span.muted', 'pas encore de note') : h('b', g.max > 0 && !/[/%]/.test(t) ? `${t} / ${Number(g.max).toLocaleString('fr-BE', { maximumFractionDigits: 1 })}` : t); };
  const items = x?.data?.filter((g) => g.type !== 'category');
  return { title: c.code || c.title, node: h('div.wrap.narrow', h('h1', 'Mes notes'), !x?.data ? waiting(x) : items.length ? h('div.card.lines', items.map((g) => h('div.line', h('div.grow', h('div', { class: g.type === 'course' && 'strong' }, g.type === 'course' ? 'Total du cours' : decode(g.name) || 'Sans nom'), plain(g.feedback) && h('div.small.muted.clip2', plain(g.feedback))), value(g)))) : empty(themeArt('balance'), 'Aucune note', "Ton prof n'a rien publié ici."), x?.data && h('p.small.muted', `Notes publiées sur ${app.school.portal}. Seuls les résultats officiels de ton école comptent.`)) };
}
grades.enter = (r) => load(`grades-${r.course}`, () => call('grades', r.course));

function web(r) {
  const w = app.web, tool = (name, ic, text, off) => button('round', ic, text, () => call('webCommand', name), { disabled: off, data: { web: name } });
  return { title: w.title || r.title, tools: [h('span.spin', { data: { web: 'spin' }, hidden: !w.loading }), tool('back', 'back', 'Page précédente', !w.back), tool('forward', 'next', 'Page suivante', !w.forward), tool('reload', 'update', 'Recharger la page'), tool('browser', 'globe', 'Ouvrir dans le navigateur')], node: h('div.web', w.error ? empty(themeArt('torus'), 'Page indisponible', w.error, button('btn.primary', null, 'Réessayer', () => { app.web = {}; call('webGo', r.url); render(); })) : null) };
}
web.enter = (r) => act(() => call('webGo', r.url));
web.paint = () => { for (const e of document.querySelectorAll('[data-web]')) { const n = e.dataset.web; if (n === 'spin') e.hidden = !app.web.loading; if (n === 'back') e.disabled = !app.web.back; if (n === 'forward') e.disabled = !app.web.forward; } };

export const pages = { home, timetable, courses, course: coursePage, deadlines, news: newsPage, bookmarks, module: modulePage, discussion, grades, web };
