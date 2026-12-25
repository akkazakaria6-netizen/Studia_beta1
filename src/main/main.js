import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { app, BrowserWindow, WebContentsView, Menu, Notification, dialog, ipcMain, nativeTheme, net, protocol, safeStorage, session, shell } from 'electron';
import { SCHOOLS, DEFAULT_SCHOOL } from './schools.js';
import { Moodle } from './moodle.js';
import { Celcat } from './timetable.js';
import { Library } from './library.js';
import { Downloads } from './downloads.js';
import { SignIn } from './signin.js';
import { Store } from './store.js';
import { WebPane } from './webpane.js';
import { openFile } from './opener.js';
import { decode, fileName, plain, plural } from '../commun/text.js';
import { describe } from '../commun/course.js';
import { countdown, time } from '../commun/dates.js';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const UI = 'app://studia/ui/index.html';

// Only when the app runs from its sources: lets the tests use a pretend school and their own folder.
const test = app.isPackaged ? {} : { school: process.env.STUDIA_ECOLE_TEST, timetable: process.env.STUDIA_HORAIRE_TEST, folder: process.env.STUDIA_DOSSIER_TEST };
if (test.folder) { app.setPath('userData', path.join(test.folder, 'donnees')); app.commandLine.appendSwitch('use-mock-keychain'); }

app.setAppUserModelId('be.studia.beta1');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true } }, { scheme: 'moodle-img', privileges: { standard: true, secure: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(start);

function start() {
  const userData = app.getPath('userData');
  const file = path.join(userData, 'reglages.json');
  let prefs = { palette: 'iris', mode: 'system', school: DEFAULT_SCHOOL };
  try { prefs = { ...prefs, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* first launch */ }
  const savePrefs = () => { fs.mkdirSync(userData, { recursive: true }); fs.writeFileSync(file, JSON.stringify(prefs)); };

  const school = { ...(SCHOOLS[prefs.school] ?? SCHOOLS[DEFAULT_SCHOOL]) };
  if (test.school) school.moodle = test.school;
  if (test.timetable) school.timetable = { ...school.timetable, url: test.timetable };
  const root = path.join(test.folder ?? app.getPath('downloads'), school.folder);
  const web = session.fromPartition(`persist:${school.id}`);
  const userAgent = web.getUserAgent().replace(/ (Electron|studia_beta1|Studia_beta1)\/\S+/gi, '');
  const fetch = (url, o) => net.fetch(url, { ...o, credentials: 'omit' });

  // The key given by Moodle, encrypted with the Windows account of the student
  const keyFile = path.join(userData, 'acces.bin');
  let key;
  const keys = {
    get() {
      if (key === undefined) { try { key = safeStorage.decryptString(fs.readFileSync(keyFile)); } catch { key = null; } }
      return key;
    },
    set(value) {
      key = value;
      if (!value) return fs.rmSync(keyFile, { force: true });
      if (safeStorage.isEncryptionAvailable()) { fs.mkdirSync(userData, { recursive: true }); fs.writeFileSync(keyFile, safeStorage.encryptString(value)); }
    },
  };

  const Hidden = new Proxy(BrowserWindow, { construct: (C, [o]) => new C({ ...o, show: false, parent: undefined }) });       // tests stay out of sight
  const signIn = new SignIn({ school, session: web, BrowserWindow: test.folder ? Hidden : BrowserWindow, shell, userAgent });
  let store;
  const moodle = new Moodle({ base: school.moodle, fetch, token: () => keys.get(), renew: (dead) => store.renew(dead) });
  const library = new Library({ index: path.join(userData, 'fichiers.json'), root });
  store = new Store({ folder: userData, moodle, timetable: new Celcat({ url: school.timetable.url, fetch }), library, keys, signIn });
  const downloads = new Downloads({ moodle, library, store, fetch });

  // Pages of the app, and pictures of the courses (they need the student's key)
  protocol.handle('app', (request) => {
    const u = new URL(request.url), target = path.normalize(path.join(SRC, decodeURIComponent(u.pathname)));
    const allowed = ['ui', 'commun'].some((d) => target.startsWith(path.join(SRC, d) + path.sep));
    return u.host === 'studia' && allowed ? net.fetch(pathToFileURL(target).toString()) : new Response(null, { status: 404 });
  });
  protocol.handle('moodle-img', (request) => {
    const target = new URL(request.url).searchParams.get('u') ?? '';
    return moodle.owns(target) && target.includes('pluginfile.php') ? fetch(moodle.fileURL(target), {}) : new Response(null, { status: 404 });
  });

  // Window

  let win = null, pane = null;
  const tell = (name, value) => { if (win && !win.isDestroyed()) win.webContents.send('studia', name, value); };
  const isDark = () => prefs.mode === 'dark' || (prefs.mode !== 'light' && nativeTheme.shouldUseDarkColors);
  const overlay = () => ({ color: '#00000000', symbolColor: isDark() ? '#ffffff' : '#1b1b1f', height: 46 });
  const paint = () => {
    nativeTheme.themeSource = ['light', 'dark'].includes(prefs.mode) ? prefs.mode : 'system';
    if (win && process.platform === 'win32') win.setTitleBarOverlay(overlay());
    win?.setBackgroundColor(isDark() ? '#191A1E' : '#F6F7FA');
  };

  function open() {
    const b = prefs.window ?? {};
    win = new BrowserWindow({
      width: b.width ?? 1240, height: b.height ?? 800, minWidth: 860, minHeight: 560, show: false, title: 'Studia_beta1', icon: path.join(SRC, 'ui', 'studia.png'),
      backgroundColor: isDark() ? '#191A1E' : '#F6F7FA', titleBarStyle: 'hidden', ...(process.platform === 'win32' ? { titleBarOverlay: overlay() } : { trafficLightPosition: { x: 16, y: 15 } }),
      webPreferences: { preload: path.join(SRC, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
    });
    if (b.maximized) win.maximize();
    win.once('ready-to-show', () => win.show());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => { if (e.url !== UI) e.preventDefault(); });
    win.on('close', () => { prefs.window = { ...win.getNormalBounds(), maximized: win.isMaximized() }; delete prefs.window.x; delete prefs.window.y; savePrefs(); store.saveNow(); });
    win.on('closed', () => { win = null; pane = null; });
    win.on('focus', () => { store.emit('change'); if (Date.now() - (store.data.lastSync ?? 0) > 10 * 60000 && store.token) store.sync(); });
    pane = new WebPane({ window: win, WebContentsView, session: web, moodle, shell, userAgent, tell, downloads: (name) => {
      fs.mkdirSync(root, { recursive: true });
      const safe = fileName(name), dot = safe.lastIndexOf('.');
      for (let n = 1; ; n++) { const f = path.join(root, n === 1 ? safe : dot > 0 ? `${safe.slice(0, dot)} (${n})${safe.slice(dot)}` : `${safe} (${n})`); if (!fs.existsSync(f)) return f; }
    } });
    paint();
    win.loadURL(UI);
  }

  const show = (route) => { if (!win) open(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (route) tell('go', route); };
  const notify = (title, body, route) => { if (!Notification.isSupported()) return; const n = new Notification({ title, body, silent: false }); n.on('click', () => show(route)); n.show(); };

  // What the window may ask for

  const findFile = (module, index) => {
    const hit = store.find(module), f = hit?.module.files[index];
    if (!f?.fileurl) throw new Error('Fichier introuvable : synchronise, puis réessaie.');
    return { ...hit, file: f };
  };
  const openOne = async (f, course) => {
    if (!moodle.owns(f.fileurl ?? '')) { pane.go(f.fileurl); return { web: f.fileurl }; }
    const got = await downloads.get(f, course);
    store.emit('change');
    const message = await openFile(got.file, shell);
    return { message: got.kept ? `Le prof a changé ce fichier. Ta version annotée est gardée sous « ${got.kept} ».` : message };
  };
  const connected = async (r) => {
    if (r.token) { store.adopt(r.token); store.changed({ save: false }); const problem = await store.sync({ manual: true }); return { ok: true, problem }; }
    return { ok: false, problem: r.error ?? (r.needsUser ? "La connexion n'a pas abouti. Réessaie." : null) };
  };

  const api = {
    start: () => ({ prefs, school: { name: school.name, short: school.short, account: school.account, portal: school.portal, moodle: school.moodle, timetable: school.timetable.url }, version: app.getVersion(), state: store.snapshot(), downloads: downloads.list(), bulk: downloads.bulk() }),
    state: () => store.snapshot(),
    contents: (id) => store.contents(id),
    allContents: () => store.data.contents,
    prefs: (change) => { const { palette, mode, filter, sort, grid } = change; Object.assign(prefs, JSON.parse(JSON.stringify({ palette, mode, filter, sort, grid }))); savePrefs(); paint(); },
    signIn: async () => connected(await signIn.ask(win)),
    signInFocus: () => signIn.focus(),
    signInCancel: () => signIn.cancel(),
    signOut: async () => {
      const { response } = await dialog.showMessageBox(win, { type: 'question', buttons: ['Se déconnecter', 'Annuler'], defaultId: 1, cancelId: 1, noLink: true, message: 'Se déconnecter de Studia ?', detail: "Tes cours et ton horaire disparaissent de l'app. Tes fichiers téléchargés restent sur ton PC." });
      if (response !== 0) return false;
      downloads.forget(); pane?.close(); store.signOut();
      await web.clearStorageData(); await web.clearCache();
      return true;
    },
    sync: () => store.sync({ manual: true }),
    refreshCourse: (id, force) => store.refreshCourse(id, { force: !!force }),
    markSeen: (course, module) => store.markSeen(course, module ?? null),
    bookmark: (module) => store.toggleBookmark(module),
    favourite: (id) => store.toggleFavourite(id),
    fileStates: (course) => {
      const folder = store.folderOf(course), out = {};
      for (const s of store.contents(course) ?? []) for (const m of s.modules) m.files.forEach((f, i) => { if (moodle.owns(f.fileurl ?? '')) out[`${m.id}-${i}`] = library.state(f, folder); });
      return out;
    },
    openFile: (module, index) => { const x = findFile(module, index); return openOne(x.file, x.course); },
    openAttachment: (course, f) => {
      if (!moodle.owns(f?.fileurl ?? '') || !f.fileurl.includes('pluginfile.php')) throw new Error('Ce fichier ne vient pas de ton école.');
      return openOne({ filename: String(f.filename), filepath: '/Pièces jointes/', fileurl: String(f.fileurl), filesize: f.filesize, timemodified: f.timemodified }, course);
    },
    revealFile: (module, index) => { const x = findFile(module, index), p = library.path(x.file, store.folderOf(x.course)); if (fs.existsSync(p)) shell.showItemInFolder(p); else throw new Error("Ce fichier n'est pas encore téléchargé."); },
    reveal: (p) => { if (path.resolve(String(p)).startsWith(root + path.sep)) shell.showItemInFolder(path.resolve(p)); },
    openFolder: () => { fs.mkdirSync(root, { recursive: true }); return shell.openPath(root); },
    downloadAll: (id) => downloads.all(id),
    stopAll: (id) => downloads.stopAll(id),
    remembered: (k) => store.remembered(k),
    assignment: (c, m) => store.assignment(c, m),
    forum: (id) => store.forum(id),
    discussion: (id) => store.discussion(id),
    page: (c, m) => store.page(c, m),
    grades: (c) => store.grades(c),
    searchGroups: (text) => store.timetable.searchGroups(String(text)),
    setGroups: (groups) => store.setGroups([...new Set(groups.map(String))].slice(0, 12)),
    refreshTimetable: () => store.refreshTimetable({ force: true }),
    external: (url) => { if (/^(mailto|tel|msteams|zoommtg):/i.test(String(url))) shell.openExternal(String(url)); },
    webGo: (url) => pane.go(String(url)),
    webPlace: (b) => pane?.place(b),
    webClose: () => pane?.close(),
    webCommand: (name) => pane?.command(name),
  };

  ipcMain.handle('studia', async (event, name, ...args) => {
    if (event.senderFrame?.url !== UI || !Object.hasOwn(api, name)) return { error: 'Demande refusée.' };
    try { return { value: await api[name](...args) }; } catch (e) { if (test.folder) console.error(name, e); return { error: e.message || 'Une erreur est survenue.' }; }
  });

  // News, reminders and automatic sync

  let queued = null;
  store.on('change', () => { queued ??= setTimeout(() => { queued = null; tell('state', store.snapshot()); }, 60); });
  store.on('contents', (id) => tell('contents', id));
  downloads.on('change', () => tell('downloads', { list: downloads.list(), bulk: downloads.bulk() }));
  store.on('news', (added) => {
    const total = added.reduce((n, a) => n + a.count, 0), names = added.map((a) => describe(store.course(a.course)).title);
    notify(plural(total, 'nouveauté'), names.length > 3 ? `${names.slice(0, 3).join(', ')}…` : names.join(', '), { page: 'news' });
  });
  const remind = () => { for (const x of store.due()) { const d = new Date(x.at); notify(x.exam ? 'Examen bientôt' : 'À rendre bientôt', `${plain(decode(x.title))} : ${countdown(d).toLowerCase()} à ${time(d)}`, { page: x.exam ? 'timetable' : 'deadlines' }); } };
  const tick = async () => { if (store.token) await store.sync(); await store.refreshTimetable(); remind(); };
  setInterval(tick, 30 * 60000);
  nativeTheme.on('updated', () => { paint(); });

  app.on('second-instance', () => show());
  app.on('activate', () => { if (!win) open(); });
  app.on('before-quit', () => store.saveNow());
  app.on('window-all-closed', () => app.quit());
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null);
  open();
  if (test.folder) globalThis.studiaTest = { store, downloads, signIn, api, win: () => win, pane: () => pane };
  tick();
}
