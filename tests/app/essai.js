// Runs the whole app against the pretend school, without showing it. Usage: electron tests/app/essai.js <folder for the pictures>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, BrowserWindow, Notification, shell, dialog } from 'electron';
import { school } from './ecole.js';

const out = process.env.STUDIA_IMAGES, folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studia-essai-')), opened = [], outside = [], told = [];
const S = await school();
Object.assign(process.env, { STUDIA_ECOLE_TEST: S.base, STUDIA_HORAIRE_TEST: S.base, STUDIA_DOSSIER_TEST: folder });
shell.openPath = async (p) => { opened.push(p); return ''; }; shell.openExternal = async (u) => { outside.push(u); }; shell.showItemInFolder = (p) => opened.push(`dossier:${p}`);
Notification.isSupported = () => { told.push(1); return false; };
dialog.showMessageBox = async () => ({ response: 0 });
BrowserWindow.prototype.show = function () {}; BrowserWindow.prototype.focus = function () {}; BrowserWindow.prototype.showInactive = function () {};
app.dock?.hide();
fs.mkdirSync(path.join(folder, 'donnees'), { recursive: true }); fs.writeFileSync(path.join(folder, 'donnees', 'reglages.json'), JSON.stringify({ mode: 'light' }));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0, failed = 0;
const until = async (what, limit = passed ? 4000 : 2500) => { const end = Date.now() + limit; for (;;) { let v; try { v = await what(); } catch { v = false; } if (v || Date.now() > end) return v; await wait(40); } };
let js = async () => '';
const check = async (name, what, limit) => { let v; try { v = typeof what === 'function' ? await until(what, limit) : what; } catch (e) { v = false; name += ` (${e.message})`; } if (v) passed++; else { failed++; const t = await js("document.querySelector('#page')?.innerText.slice(0,300)").catch(() => ''); console.log(`✖ ${name}\n   ${JSON.stringify(t)}`); if (failed > 5) throw new Error('trop de ratés'); } };

app.on('web-contents-created', (_, w) => { w.on('console-message', (e) => { if (process.env.STUDIA_JOURNAL) console.log('[page]', e.level, e.message, e.sourceId, e.lineNumber); }); w.on('preload-error', (_e, f, x) => console.log('[preload]', f, x)); w.on('did-fail-load', (_e, c, d, u) => c !== -3 && console.log('[charge]', c, d, u)); w.on('render-process-gone', (_e, d) => console.log('[mort]', d.reason)); });
await import(process.env.STUDIA_SOURCE ?? '../../src/main/main.js');       // STUDIA_SOURCE: the packed version
run();       // not awaited: Electron starts only once this file has been read
async function run() {
await until(() => globalThis.studiaTest?.win());
const T = globalThis.studiaTest, win = T.win(), problems = [];
win.webContents.on('console-message', (e) => { if (['error', 'warning'].includes(e.level) && !/Electron Security Warning|inline event handler|main\/main\.js/.test(e.message)) problems.push(e.message); });
win.setSize(1240, 800); win.webContents.setBackgroundThrottling(false);
js = (code) => win.webContents.executeJavaScript(code);
const text = () => js("document.body.innerText"), has = (t) => async () => (await text()).includes(t);
const press = (t, scope) => js(`(() => { const all = [...document.querySelectorAll(${JSON.stringify(scope)} + ' button')].filter((x) => !x.disabled), b = all.find((x) => x.innerText.trim().startsWith(${JSON.stringify(t)}) || x.title.startsWith(${JSON.stringify(t)})); b?.click(); return !!b; })()`);
const click = async (t, scope = 'body') => { await wait(120); if (!(await until(() => press(t, scope), 2500))) { failed++; console.log(`✖ bouton « ${t} » introuvable`); } await wait(80); };
const shot = async (name) => { if (!out) return; for (let n = 0; n < 3; n++) { win.webContents.invalidate(); await wait(90); await win.webContents.capturePage(undefined, { stayHidden: true }); } fs.writeFileSync(path.join(out, `${name}.png`), (await win.webContents.capturePage(undefined, { stayHidden: true })).toPNG()); };
const signWindow = () => BrowserWindow.getAllWindows().find((w) => w !== win);

try {
  // Connection
  await check('écran de bienvenue', has('Se connecter avec mon compte Vinci')); if (failed) throw new Error('écran vide');
  await win.webContents.insertCSS('.part { content-visibility: visible !important }');      // a hidden window skips what is below the fold
  await shot('01-bienvenue');
  await click('Se connecter avec');
  await check("la page de l'école s'ouvre", async () => signWindow()?.webContents.getURL().includes('/faux-microsoft'));
  await check('le titre montre le site', async () => signWindow()?.getTitle().includes('localhost'));
  await check('attente affichée', has('Termine la connexion'));
  await signWindow().webContents.executeJavaScript("document.getElementById('ok').click()");
  await check('connecté : le prénom', has('Camille'));
  await check('fenêtre de connexion fermée', async () => !signWindow());
  await check('clé enregistrée, chiffrée', () => { const f = path.join(folder, 'donnees', 'acces.bin'); return fs.existsSync(f) && ![...S.tokens].some((t) => fs.readFileSync(f, 'latin1').includes(t)); });
  await check('choix du groupe proposé', has('Ton horaire'));
  await js("(() => { const i = document.querySelector('dialog input'); i.value = '1aps'; i.dispatchEvent(new Event('input')); })()");
  await check('groupes trouvés', has('1APS G1'));
  await shot('02-groupe');
  await click('1APS G1', 'dialog .results'); await js("(() => { const i = document.querySelector('dialog input'); i.value = '1bbm'; i.dispatchEvent(new Event('input')); })()");
  await check('deuxième groupe', () => js("document.querySelector('dialog .results')?.innerText.includes('1BBM')")); await click('1BBM', 'dialog .results'); await click('Enregistrer', 'dialog');
  await check('horaire reçu', () => T.store.data.lessons.length > 200);
  await check('tous les cours actifs reçus', () => Object.keys(T.store.data.contents).length === 7);
  await check('accueil : examens', has('Examens')); await wait(300);
  await shot('03-accueil');

  // Timetable
  await click('Horaire', 'nav'); await check('horaire affiché', has('Semaine')); await shot('04-horaire-vide');
  await click('Voir la semaine'); await check('grille', () => js("document.querySelectorAll('.les').length > 2")); await shot('05-horaire');
  await js("document.querySelector('.les').click()"); await check("détail d'une séance", () => js("document.querySelector('dialog').open")); await shot('06-seance'); await click('Fermer', 'dialog');
  await click('Examens'); await check('liste des examens', () => js("document.querySelectorAll('#page .line').length > 3")); await shot('07-examens');

  // Course
  await click('Mes cours', 'nav'); await check('grille des cours', () => js("document.querySelectorAll('.tile').length === 6")); await shot('08-cours');
  await js("[...document.querySelectorAll('.tile')].find((t) => t.innerText.includes('Anatomie')).click()");
  await check('page du cours', has('Chapitre 1 : le squelette')); await check('sous-section', has('Questions des années passées')); await wait(400); await shot('09-cours-anatomie');
  const t = await text();
  await check('document caché invisible', !t.includes('réservé au prof')); await check('accents décodés', t.includes('Syllabus d’anatomie')); await check('aucun script des profs', (await js('document.title')) === 'Studia_beta1' && !(await js("document.querySelector('.rich script, .rich iframe')")));
  await check('image du cours affichée', () => js("document.querySelector('.rich img')?.naturalWidth > 0"));
  await click('Syllabus'); await check('ligne stable pendant le téléchargement', () => js("(() => { const e = document.querySelector('[data-id=\"501-0\"].busy'); return e && e.closest('.line').offsetHeight < 60; })()")); await check('progression', () => js("document.querySelector('#hud .card')?.innerText.includes('%')")); await shot('10-telechargement');
  await check('PDF ouvert', () => opened.some((p) => p.endsWith('Syllabus.pdf'))); await check('coche verte', () => js("document.querySelector('[data-id=\"501-0\"]').classList.contains('current')"));
  await check('carte disparue après 1 seconde', () => js("!document.querySelector('#hud .card')"), 2500);
  await check('la ligne ne bouge pas', () => js("document.querySelector('[data-id=\"501-0\"]').closest('.line').offsetHeight < 60"));
  const f = opened.find((p) => p.endsWith('Syllabus.pdf')); await check('fichier complet', fs.statSync(f).size === 2400000 && f.includes(path.join('Studia Vinci', 'APSV1181 – Anatomie générale (2026-27)')));
  await click('Diapositives du chapitre'); await click('Diapositives (version'); await check('deux « Copie.pdf » séparés', () => new Set(opened.filter((p) => /Copie/.test(p))).size === 2);
  await click('Exercices et corrigés'); await check('dossier déplié', has('Annexes/Tableau.xlsx'));
  await click('Rapport de laboratoire', '#page'); await check('devoir de groupe', has('Remis par ton groupe')); await check('note', has('15,00')); await check('consignes', has('Rends un PDF')); await shot('11-devoir');
  await click('Consignes.pdf'); await check('pièce jointe', () => opened.some((p) => p.endsWith('Consignes.pdf')));
  await click('Retour'); await check('retour au cours', has('Chapitre 1 : le squelette')); await check('dossier resté ouvert', has('Annexes/Tableau.xlsx'));
  await click('Annonces', '#page'); await check('forum', has('Report du labo de jeudi')); await js("document.querySelector('#page .card').click()"); await check('discussion', has('Sacha Petit')); await shot('12-discussion');
  await click('Horaire labo.pdf', '#page'); await check('pièce jointe du forum', () => opened.some((p) => p.endsWith('Horaire labo.pdf')));
  await click('Retour'); await click('Retour'); await check('au cours', has('Chapitre 1')); await click('Plan du cours', '#page'); await check('page de texte', has('Muscles')); await click('Retour');
  await click('Mes notes'); await check('notes refusées : expliqué', has("ne donne pas accès")); await click('Retour');
  await click('Tout télécharger'); await check('tout téléchargé', has('sur ton PC.'), 8000); await check('rien ne manque', () => js("![...document.querySelectorAll('[data-file]')].some((e) => !e.classList.contains('current'))"));

  // Web pages
  await click("Test du chapitre 1"); await check('page web connectée toute seule', async () => T.pane() && js("document.querySelector('.bar .name').innerText.includes('MooVin')"));
  const pane = win.contentView.children.at(-1);
  await check('revient sur la bonne page', async () => (await pane.webContents.executeJavaScript('document.body.innerText')).includes('/mod/quiz/view.php?id=508'));
  await check('place de la page', async () => { const b = pane.getBounds(), r = await js("(() => { const r = document.querySelector('.web').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()"); return b.width > 500 && Math.abs(b.x - r[0]) < 2 && b.height > 300 && b.height <= r[3] + 1; });
  await pane.webContents.executeJavaScript("document.getElementById('dl').click()"); await check('téléchargement depuis la page', () => fs.existsSync(path.join(folder, 'Studia Vinci', 'Depuis le web.pdf')));
  await shot('13-web'); await click('Retour'); await check('page web refermée', () => win.contentView.children.length <= 1 || !win.contentView.children.includes(pane));

  // News
  S.extra = true; S.version = 2; await click('Synchroniser'); await check('nouveauté et mise à jour', () => T.store.data.fresh[1].length === 1 && T.store.data.updated[1].length === 1); await check('notification envoyée', () => told.length > 0);
  await click('Nouveautés', 'nav'); await check('liste des nouveautés', has('Nouveau chapitre')); await check('document modifié signalé', has('MIS À JOUR')); await shot('14-nouveautes');
  await click('Nouveau chapitre', '#page'); await check('nouveauté vue après ouverture', () => T.store.data.fresh[1].length === 0);
  await click('Échéances', 'nav'); await check('échéances', has('Projet Java')); await shot('15-echeances'); await click('Rapport de laboratoire', '#page'); await check("échéance ouvre le devoir dans l'app", has('Remis par ton groupe'));
  await js("dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))"); await js("(() => { const i = document.querySelector('dialog input'); i.value = 'tableau'; i.dispatchEvent(new Event('input')); })()"); await check('recherche dans les dossiers', () => js("document.querySelector('dialog .results').innerText.includes('Tableau.xlsx')")); await shot('16-recherche'); await js("document.querySelector('dialog').close()");
  await js("document.querySelector('nav .row .tag').closest('button').click()"); await click('Ajouter aux signets', '#page'); await click('Signets', 'nav'); await check('signet', () => js("document.querySelectorAll('#page .item').length === 1"));

  // Connection lost, renewed alone, then really lost
  const before = [...S.tokens]; S.tokens.clear(); const n = S.logins; await click('Synchroniser'); await check('clé expirée : reconnexion toute seule', () => S.logins === n + 1 && !T.store.ui.syncing && T.store.ui.connection === 'ok'); await check('nouvelle clé', () => !before.includes(T.store.token));
  S.tokens.clear(); S.sessions.clear(); await click('Synchroniser'); await check('session finie : bandeau', has('demande de te reconnecter'), 12000); await check('les cours restent', () => T.store.data.courses.length === 8); await click('Accueil', 'nav'); await wait(200); await shot('17-reconnexion');
  await click('Se reconnecter'); await check('page de connexion', async () => signWindow()?.webContents.getURL().includes('/faux-microsoft')); await signWindow().webContents.executeJavaScript("document.getElementById('ok').click()"); await check('reconnecté', async () => T.store.ui.connection === 'ok' && !(await text()).includes('demande de te reconnecter'));
  S.down = true; await click('Synchroniser'); await check('panne : expliqué', has('ne répond pas')); S.down = false; await click('Synchroniser'); await check('panne finie', () => !T.store.ui.warning && !T.store.ui.syncing);
  S.brokenCourse = 2; await click('Synchroniser'); await check('un cours en panne : le reste marche', has('1 cours non actualisé')); S.brokenCourse = 0;

  // Appearance
  await js("dispatchEvent(new KeyboardEvent('keydown', { key: ',', ctrlKey: true }))"); await click('Sombre', 'dialog'); await click('Océan', 'dialog'); await check('sombre', () => js("document.documentElement.hasAttribute('data-dark') && document.documentElement.dataset.palette === 'ocean'")); await shot('18-reglages'); await js("document.querySelector('dialog').close()"); await shot('19-accueil-sombre');
  await js("[...document.querySelectorAll('nav .row')].find((t) => t.innerText.includes('Anatomie')).click()"); await wait(300); await shot('20-cours-sombre');
  await click('Horaire', 'nav'); await click('Semaine'); await wait(200); await shot('21-horaire-sombre');
  await js("dispatchEvent(new KeyboardEvent('keydown', { key: ',', ctrlKey: true }))"); await click('Clair', 'dialog'); await click('Iris', 'dialog'); await js("document.querySelector('dialog').close()");
  win.setSize(860, 560); await click('Accueil', 'nav'); await wait(300); await check('petite fenêtre : rien ne dépasse', () => js("document.querySelector('#page').scrollWidth <= document.querySelector('#page').clientWidth + 1")); await shot('22-petite'); win.setSize(1240, 800);

  // Safety of the window
  await check('demande inconnue refusée', async () => js("window.studia.call('constructor').then(() => false, () => true)"));
  await check('fichier étranger refusé', async () => js("window.studia.call('openAttachment', 1, { filename: 'x', fileurl: 'https://evil.example/pluginfile.php/x' }).then(() => false, () => true)"));
  await check('fichiers du PC inaccessibles', async () => js("fetch('app://studia/main/main.js').then((r) => !r.ok, () => true)"));
  T.store.saveNow(); await check('aucune clé dans les données', () => { const d = fs.readFileSync(path.join(folder, 'donnees', 'donnees.json'), 'utf8'); return d.length > 1000 && !T.store.token.split('').every((c) => false) && !d.includes(T.store.token); });
  T.api.signOut(); await check('déconnexion', has('Se connecter avec mon compte Vinci')); await check('données effacées', () => !fs.existsSync(path.join(folder, 'donnees', 'donnees.json')) && !fs.existsSync(path.join(folder, 'donnees', 'acces.bin'))); await check('fichiers gardés', fs.existsSync(f));
  await check('aucun lien ouvert dehors', outside.length === 0); await check(`aucune erreur dans la fenêtre : ${[...new Set(problems)].slice(0, 4).join(' | ')}`, problems.length === 0);
  if (failed && passed === 0) throw new Error('rien ne marche');
} catch (e) { failed++; console.log('✖ arrêt :', e.stack); }
console.log(`${passed} réussis, ${failed} ratés`);
fs.rmSync(folder, { recursive: true, force: true });
app.exit(failed ? 1 : 0);
}
