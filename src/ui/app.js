import { h, button, spinner } from './dom.js';
import { icon } from './icons.js';
import { pages, titleOf } from './pages.js';
import { search, settings, groupsPanel } from './panels.js';
import { relative } from '../commun/dates.js';
import { initials, PALETTES as PAIRS } from '../commun/course.js';

export const call = window.studia.call;
const $ = (id) => document.getElementById(id);

/** Everything on screen comes from here. */
export const app = { state: null, prefs: {}, school: {}, version: '', contents: new Map(), files: new Map(), downloads: [], bulk: {}, web: {}, ui: new Map() };
export const course = (id) => app.state.courses.find((c) => c.id === id) ?? null;
export const colors = (c) => (c ? { '--p0': PAIRS[c.palette][0], '--p1': PAIRS[c.palette][1] } : {});
export const art = (c) => `art/${c.shape}-${c.palette}.png`;
export const themeArt = (name) => `art/theme-${name}-${app.prefs.palette}.png`;

/** Small memory of a page: an open folder, a filter, a typed word. */
export function local(key, start) { if (!app.ui.has(key)) app.ui.set(key, start); return app.ui.get(key); }
export function setLocal(key, value) { app.ui.set(key, value); render(); }

/** A text field that survives the page being drawn again. */
const fields = new Map();
export function field(key, placeholder, onchange) {
  if (!fields.has(key)) {
    const e = h('input', { type: 'text', placeholder, spellcheck: false, 'aria-label': placeholder });
    e.addEventListener('input', () => fields.get(key).change(e.value));
    fields.set(key, { e, change: onchange });
  }
  const f = fields.get(key); f.change = onchange;
  return f.e;
}
export const clearField = (key) => { const f = fields.get(key); if (f) f.e.value = ''; };

// Navigation

let stack = [{ page: 'home' }];
export const here = () => stack.at(-1);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function go(route) { leave(); stack = [route]; app.ui.delete('scroll'); show(route); }
export function push(route) { leave(); here().scroll = $('page')?.scrollTop ?? 0; stack.push(route); show(route); }
export function back() { if (stack.length < 2) return; leave(); stack.pop(); show(here(), here().scroll ?? 0); }
function leave() { if (here().page === 'web') call('webClose'); app.web = {}; }

function show(route, scroll = 0) {
  const draw = () => { render(); const p = $('page'); if (p) p.scrollTop = scroll; };
  if (document.startViewTransition && !document.hidden) {
    const t = document.startViewTransition(draw);
    for (const p of [t.ready, t.finished]) p.catch(() => { /* cut short by the next click, or by a minimised window */ });
  } else draw();
  pages[route.page]?.enter?.(route);
}

export async function openURL(url, title = '') {
  if (/^(mailto|tel|msteams|zoommtg):/i.test(url)) return call('external', url);
  let u; try { u = new URL(url); } catch { return toast("Ce lien n'est pas valable."); }
  if (u.origin === new URL(app.school.moodle).origin) {
    const id = Number(u.searchParams.get('id'));
    if (u.pathname === '/course/view.php' && course(id)) return go({ page: 'course', id });
    if (/^\/mod\/\w+\/view\.php$/.test(u.pathname)) { const m = findModule(id); if (m) return openModule(m.module, m.course); }
    if (/^\/mod\/forum\/discuss\.php$/.test(u.pathname)) return push({ page: 'discussion', id: Number(u.searchParams.get('d')), title, course: here().course ?? here().id });
    if (u.pathname.includes('pluginfile.php')) {
      const name = decodeURIComponent(u.pathname.split('/').at(-1));
      return openAttachment(here().course ?? here().id, { filename: name, fileurl: url });
    }
  }
  push({ page: 'web', url: u.href, title: title || u.host, course: here().course ?? here().id });
}

export function findModule(id) {
  for (const [c, sections] of app.contents) for (const s of sections ?? []) { const m = s.modules.find((x) => x.id === id); if (m) return { course: c, module: m }; }
  return null;
}
const isFile = (m) => ['resource', 'pdfannotator'].includes(m.modname) && m.files.length > 0;
export { isFile };

export async function openModule(m, courseId) {
  if (isFile(m)) { if (await openFile(m, 0)) call('markSeen', courseId, m.id); return; }
  call('markSeen', courseId, m.id);
  if (m.modname === 'url' && m.link) return openURL(m.link, m.name);
  if (['assign', 'forum', 'page', 'folder'].includes(m.modname)) return push({ page: 'module', course: courseId, module: m.id });
  if (m.url) return push({ page: 'web', url: m.url, title: m.name, course: courseId });
  toast("Cet élément n'a rien à ouvrir.");
}

const opened = (r) => { if (r?.web) push({ page: 'web', url: r.web, title: '', course: here().course ?? here().id }); else if (r?.message) toast(r.message); return true; };
export const openFile = (m, index) => act(async () => opened(await call('openFile', m.id, index)));
export const openAttachment = (c, f) => act(async () => opened(await call('openAttachment', c, f)));

/** Runs something and says so when it fails. */
export async function act(work) { try { return await work(); } catch (e) { toast(e.message, true); return false; } }

// Messages

let toastTimer;
const clearToast = () => { $('toast').replaceChildren(); placeWeb(); };
export function toast(text, bad = false, file = null) {
  if (!text) return;
  clearTimeout(toastTimer);
  $('toast').replaceChildren(h('div', icon(bad ? 'warn' : 'info'), h('span', text), file && button('linkish', null, 'Afficher', () => call('reveal', file)), button('round', 'close', 'Fermer', clearToast)));
  toastTimer = setTimeout(clearToast, 7000);
  placeWeb();
}

/** A panel over the page. The school's page, drawn above everything by Windows, steps aside meanwhile. */
export function panel(content, { onclose } = {}) {
  const d = $('panel');
  if (d.open) d.close();
  d.replaceChildren(content);
  d.onclose = () => { d.replaceChildren(); placeWeb(); onclose?.(); };
  d.onclick = (e) => { if (e.target === d) d.close(); };
  call('webPlace', null);
  d.showModal();
  d.querySelector('input')?.focus();
}
export const closePanel = () => $('panel').close();

export function menu(at, items) {
  document.querySelector('.menu')?.remove();
  const box = h('div.menu', { role: 'menu' }, items.filter(Boolean).map((x) => (x === '-' ? h('hr') : button('', x.icon, x.text, () => { close(); x.run(); }))));
  document.body.append(box);
  const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y };
  box.style.left = `${Math.max(8, Math.min(at instanceof Element && at.closest('.side') ? r.right - box.offsetWidth : r.left, innerWidth - box.offsetWidth - 8))}px`;
  box.style.top = `${r.bottom + 6 + box.offsetHeight > innerHeight ? Math.max(8, r.top - box.offsetHeight - 6) : r.bottom + 6}px`;
  const close = () => { box.remove(); removeEventListener('pointerdown', out, true); removeEventListener('keydown', esc, true); };
  const out = (e) => { if (!box.contains(e.target)) close(); }, esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('pointerdown', out, true); addEventListener('keydown', esc, true);
  box.querySelector('button')?.focus();
}

// Drawing

function sidebar() {
  const s = app.state, r = stack[0], week = s.events.filter((e) => e.timesort * 1000 > Date.now() && e.timesort * 1000 < Date.now() + 7 * 864e5).length;
  const news = (c) => c.fresh.length + c.updated.length, total = s.courses.filter((c) => !c.hidden).reduce((n, c) => n + news(c), 0);
  const row = (page, ic, text, count) => h('button.row', { class: r.page === page && 'on', 'aria-current': r.page === page && 'page', onclick: () => go({ page }) }, icon(ic), h('span.grow', text), count > 0 && h('span.count', count));
  const active = s.courses.filter((c) => c.status === 'current' && !c.hidden).sort((a, b) => (a.code || a.title).localeCompare(b.code || b.title, 'fr'));
  const status = s.connection === 'renewing' ? 'Reconnexion…' : s.syncing ? 'Synchronisation…' : s.connection === 'needsLogin' ? 'À reconnecter' : s.offline ? 'Hors ligne' : s.lastSync ? (Date.now() - s.lastSync < 60000 ? 'À jour' : `À jour ${relative(new Date(s.lastSync))}`) : '';
  return h('aside.side',
    h('div.brand', h('img', { src: 'studia.png', alt: '' }), 'Studia', h('small', 'BETA 1')),
    h('nav', { 'aria-label': 'Navigation' }, row('home', 'home', 'Accueil'), row('timetable', 'calendar', 'Horaire'), row('courses', 'grid', 'Mes cours'), row('deadlines', 'clock', 'Échéances', week), row('news', 'spark', 'Nouveautés', total), row('bookmarks', 'bookmark', 'Signets'),
      h('button.row', { onclick: () => act(() => call('openFolder')) }, icon('folder'), h('span.grow', 'Fichiers téléchargés')),
      active.length > 0 && h('h4', 'Cours actifs'),
      active.map((c) => h('button.row', { class: r.page === 'course' && r.id === c.id && 'on', title: c.title, onclick: () => go({ page: 'course', id: c.id }) }, h('span.tag', { vars: colors(c) }, c.initials), h('span.grow', h('span.clip', { vars: { display: 'block' } }, c.title), c.code && h('small', c.code)), news(c) > 0 && h('span.count', news(c))))),
    h('div.me', h('span.face', initials(s.site?.fullname ?? '?')), h('div.grow', h('div.clip.strong', s.site?.fullname ?? app.school.short), h('div.small.muted.clip', status)),
      button('round', 'more', 'Menu', (e) => menu(e.currentTarget, [
        { icon: 'sync', text: 'Synchroniser', run: sync }, { icon: 'settings', text: 'Réglages et apparence', run: settings }, { icon: 'users', text: "Groupes de l'horaire", run: groupsPanel },
        { icon: 'globe', text: `Ouvrir ${app.school.portal}`, run: () => push({ page: 'web', url: `${app.school.moodle}/my/`, title: app.school.portal }) }, '-',
        s.connection === 'needsLogin' && { icon: 'key', text: 'Se reconnecter', run: signIn }, { icon: 'exit', text: 'Se déconnecter', run: async () => { if (await call('signOut')) { app.contents.clear(); app.files.clear(); app.ui.clear(); stack = [{ page: 'home' }]; } } }]))));
}

function toolbar(view) {
  const r = here();
  return h('header.bar', stack.length > 1 && button('round', 'back', 'Retour (Alt + ←)', back), h('div.name.grow.clip', view.title ?? ''), view.tools,
    r.page !== 'web' && h('button.find', { onclick: search, title: 'Chercher dans tous tes cours' }, icon('search'), 'Chercher', h('kbd', 'Ctrl K')),
    button('round', 'sync', 'Synchroniser (Ctrl + R)', sync, { disabled: app.state.syncing }));
}

export function render() {
  const s = app.state, root = $('app');
  if (!s.account) { root.replaceChildren(hello()); return; }
  const focus = document.activeElement?.tagName === 'INPUT' ? document.activeElement : null, scroll = $('page')?.scrollTop ?? 0, side = root.querySelector('nav')?.scrollTop ?? 0, before = root.dataset.route, now = JSON.stringify({ ...here(), scroll: 0 });
  if (['course', 'module', 'grades'].includes(here().page) && !course(here().course ?? here().id)) stack = [{ page: 'home' }];
  const view = pages[here().page](here()), page = h('div', { id: 'page', tabIndex: -1 }, view.node);
  root.replaceChildren(h('div.shell', sidebar(), h('main.main', toolbar(view),
    s.connection === 'needsLogin' && h('div.banner', icon('key'), h('div.grow', h('div.strong', `${app.school.short} demande de te reconnecter`), h('div.small.muted', 'Tes cours, tes fichiers et ton horaire restent là.')), button('btn.primary', null, signing ? 'Connexion en cours…' : 'Se reconnecter', signIn)), page)));
  root.dataset.route = now;
  root.querySelector('nav').scrollTop = side;
  if (before === now) page.scrollTop = scroll;
  if (focus?.isConnected && !$('panel').open) focus.focus();
  placeWeb();
  view.after?.(page);
}

// First screen

let signing = false;
export async function signIn() {
  if (signing) return call('signInFocus');
  signing = true; render();
  const r = await act(() => call('signIn'));
  signing = false; render();
  if (r && r.problem) toast(r.problem, true);
  if (r && r.ok && !app.state.groups.length) groupsPanel();
}

function hello() {
  return h('div.hello', h('div.in', h('img.art', { src: `art/theme-book-${app.prefs.palette}.png`, alt: '' }), h('h1', 'Studia'), h('p.muted', 'Tes cours, ton horaire et tes examens au même endroit.'),
    h('div.card.pick', h('span.ic', icon('school')), h('div.grow', h('div.strong', app.school.name), h('div.small.muted', `${app.school.portal} et horaire en ligne`)), icon('check')),
    signing ? h('div.btns', h('span.spin'), h('span', 'Termine la connexion dans la fenêtre qui vient de s’ouvrir.'), button('linkish', null, 'Annuler', () => call('signInCancel'))) : button('btn.primary.big', 'key', `Se connecter avec mon compte ${app.school.short}`, signIn),
    h('p.small.muted', `Utilise ${app.school.account}. Tu te connectes sur la page officielle de Microsoft : Studia ne voit pas ton mot de passe. À « Rester connecté ? », choisis Oui.`),
    h('p.small.muted', "Studia_beta1 est faite par un étudiant. Ce n'est pas une app officielle de l'école.")));
}

export const sync = () => act(async () => { const problem = await call('sync'); toast(problem, true); });

// The school's page inside the window

export function placeWeb() {
  if (here().page !== 'web') return;
  const slot = document.querySelector('.web');
  if (!slot || $('panel').open || app.web.error) return void call('webPlace', null);
  const r = slot.getBoundingClientRect();
  // That page is drawn above everything: it leaves room for a message.
  call('webPlace', { x: r.x, y: r.y, width: r.width, height: r.height - ($('toast').firstChild ? $('toast').offsetHeight + 40 : 0) });
}

// Downloads

function drawDownloads() {
  const items = app.downloads, active = items.filter((d) => !d.done).length;
  $('hud').replaceChildren(...(items.length ? [h('div.card', h('div.small.strong.muted', active === 0 ? 'Téléchargements terminés' : active === 1 ? '1 téléchargement' : `${active} téléchargements`),
    items.slice(0, 4).map((d) => h('div', h('div', { class: 'btns' }, h('span.grow.clip', d.name), d.done ? h('span.state.current', icon('check')) : d.progress !== null && h('span.small.muted', `${Math.round(d.progress * 100)} %`)),
      h('div.prog', { class: d.done ? 'done' : d.progress === null && 'unknown', vars: { '--v': (d.progress ?? 0) * 100 } }, h('i')))), items.length > 4 && h('div.small.muted', `+ ${items.length - 4} autres`))] : []));
  if (items.length && $('hud').dataset.shown) $('hud').firstChild.style.animation = 'none';
  $('hud').dataset.shown = items.length ? '1' : '';
  paintFiles();
}

export const keyOf = (f) => (f.fileurl ?? f.filename).split('?')[0].replace('/webservice/pluginfile.php', '/pluginfile.php');
const STATE = { current: ['check', 'Sur ton PC'], outdated: ['update', 'Nouvelle version disponible'], missing: ['download', 'Pas encore téléchargé'] };

/** Green check, orange arrow or progress ring, without drawing the page again. */
export function paintFiles() {
  for (const e of document.querySelectorAll('[data-file]')) {
    const d = app.downloads.find((x) => x.key === e.dataset.file && !x.done), st = d ? 'busy' : app.files.get(e.dataset.id) ?? 'missing', v = d ? Math.round((d.progress ?? 0.08) * 100) : 0;
    if (e.dataset.now === `${st}${v}`) continue;
    e.dataset.now = `${st}${v}`; e.className = `state ${st}`;
    if (d) { e.title = 'Téléchargement…'; e.replaceChildren(h('span.ring', { vars: { '--v': v } })); } else { e.title = STATE[st][1]; e.replaceChildren(icon(STATE[st][0])); }
  }
  for (const e of document.querySelectorAll('[data-bulk]')) { const p = app.bulk[e.dataset.bulk], text = p === undefined ? 'Tout télécharger' : `Arrêter (${Math.round(p * 100)} %)`; if (e.lastChild.textContent !== text) e.lastChild.textContent = text; }
}
export async function loadFiles(id) { const st = await act(() => call('fileStates', id)); if (st) for (const [k, v] of Object.entries(st)) app.files.set(k, v); paintFiles(); }
export async function loadContents(id) { app.contents.set(id, await call('contents', id)); await loadFiles(id); }

// Start

const dark = matchMedia('(prefers-color-scheme: dark)');
export function paintTheme() {
  const d = document.documentElement, m = app.prefs.mode;
  d.dataset.palette = app.prefs.palette; d.toggleAttribute('data-dark', m === 'dark' || (m !== 'light' && dark.matches));
}
export async function setPrefs(change) { Object.assign(app.prefs, change); paintTheme(); await call('prefs', change); }

const events = {
  state(s) {
    const files = app.state && s.account; app.state = s;
    if (!s.account) stack = [{ page: 'home' }];
    render();
    if (files && ['course', 'module'].includes(here().page)) loadFiles(here().course ?? here().id);
  },
  contents: async (id) => { await loadContents(id); if ((here().course ?? here().id) === id || ['bookmarks', 'news', 'home'].includes(here().page)) render(); },
  downloads: (d) => { const was = app.downloads.filter((x) => !x.done).length; app.downloads = d.list; app.bulk = d.bulk; drawDownloads(); if (was > d.list.filter((x) => !x.done).length && (here().course ?? here().id)) loadFiles(here().course ?? here().id); },
  web: (w) => { const e = app.web.error !== w.error; app.web = w; if (here().page === 'web') { const t = document.querySelector('.bar .name'); if (e) render(); else if (t) t.textContent = w.title || here().title; pages.web.paint?.(); } },
  toast: (t) => toast(t.text, false, t.file),
  go: (r) => { if (app.state.account) go(r); },
};

async function start() {
  document.documentElement.classList.add(window.studia.windows ? 'win' : 'mac');
  const s = await call('start');
  Object.assign(app, { prefs: s.prefs, school: s.school, version: s.version, state: s.state, downloads: s.downloads, bulk: s.bulk });
  for (const [id, c] of Object.entries(await call('allContents'))) app.contents.set(Number(id), c);
  paintTheme(); dark.addEventListener('change', paintTheme);
  window.studia.on((name, value) => events[name]?.(value));
  render(); drawDownloads();
  addEventListener('resize', placeWeb);
  setInterval(() => { if (!document.hidden && here().page !== 'web' && !$('panel').open) render(); }, 60000);
  addEventListener('keydown', (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    if (!app.state.account) return;
    if (ctrl && e.key.toLowerCase() === 'k') { e.preventDefault(); search(); } else if (ctrl && e.key.toLowerCase() === 'r') { e.preventDefault(); sync(); } else if (ctrl && e.key === ',') { e.preventDefault(); settings(); } else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); back(); }
  });
  addEventListener('mouseup', (e) => { if (e.button === 3) back(); });
}
start().catch((e) => { document.body.replaceChildren(spinner(`Studia n'a pas pu démarrer : ${e.message}`)); });
export { titleOf };
