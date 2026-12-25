// Checks Vinci's real servers without an account: the sign-in page and the public timetable. Nothing is typed or sent.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { app, BrowserWindow, Notification } from 'electron';
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'studia-vrai-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
process.env.STUDIA_DOSSIER_TEST = folder; BrowserWindow.prototype.show = function () {}; BrowserWindow.prototype.focus = function () {}; Notification.isSupported = () => false; app.dock?.hide();
await import('../../src/main/main.js');
(async () => {
  while (!globalThis.studiaTest?.win()) await wait(50);
  const { store, signIn } = globalThis.studiaTest;
  try {
    const groups = await store.timetable.searchGroups('1BIN'); console.log('groupes :', groups.slice(0, 6).map((g) => `${g.id} (${g.department})`).join(', '));
    for (const g of [groups[0]?.id, '1APS G1'].filter(Boolean)) { const l = await store.timetable.lessons([g]); console.log(`${g} : ${l.length} séances, ${l.filter((x) => x.exam).length} examens, ${l.filter((x) => x.off).length} congés ; premier examen : ${JSON.stringify(l.find((x) => x.exam && x.start > new Date().toISOString()))?.slice(0, 330)}`); }
    const asked = signIn.ask(null); let page = '';
    for (let i = 0; i < 80 && !/microsoft/.test(page); i++) { await wait(200); page = BrowserWindow.getAllWindows().map((w) => w.webContents.getURL()).find((u) => /^https/.test(u)) ?? ''; }
    await wait(1500); const w = BrowserWindow.getAllWindows().find((x) => /microsoft/.test(x.webContents.getURL()));
    console.log('page de connexion :', page.split('?')[0], '| titre :', w?.getTitle(), '| champ adresse :', await w?.webContents.executeJavaScript("!!document.querySelector('input[type=email], input[name=loginfmt]')"));
    signIn.cancel(); console.log('annulée :', JSON.stringify(await asked));
    const t = Date.now(); console.log('sans session :', JSON.stringify(await signIn.silent()), `en ${Math.round((Date.now() - t) / 1000)} s`);
  } catch (e) { console.log('ERREUR', e.stack); }
  fs.rmSync(folder, { recursive: true, force: true }); app.exit(0);
})();
