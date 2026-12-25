import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { describe, baseCode, status, shape, initials, paletteIndex } from '../src/commun/course.js';
import { decode, plain, matches, size, extension, fileName, plural } from '../src/commun/text.js';
import { parseCalendar, parseEvent } from '../src/commun/celcat.js';
import { monday, isoDay, addDays, countdown, dayTitle, relative, weekTitle } from '../src/commun/dates.js';
import { readToken } from '../src/main/signin.js';
import { Library } from '../src/main/library.js';
import { Moodle } from '../src/main/moodle.js';
import { kindOf, findEditor } from '../src/main/opener.js';

const sample = (n) => JSON.parse(fs.readFileSync(new URL(`exemples/${n}.json`, import.meta.url), 'utf8'));

test('nom, code et année des cours', () => {
  assert.deepEqual(describe({ fullname: 'APSV1130 - Anatomie et physiologie 2026-2027', shortname: 'x' }), { code: 'APSV1130', title: 'Anatomie et physiologie', year: '2026-27' });
  assert.deepEqual(describe({ fullname: 'Algorithmique [BINV-1010]', shortname: 'BINV-1010_2026', startdate: Date.UTC(2026, 8, 14) / 1000 }), { code: 'BINV-1010', title: 'Algorithmique', year: '2026-27' });
  assert.equal(describe({ fullname: 'Espace étudiants &amp; stages', shortname: 'Espace étudiants &amp; stages' }).title, 'Espace étudiants & stages');
  assert.equal(describe({ fullname: 'Notes 2026-2030 du projet' }).year, null);
  assert.equal(describe({}).title, 'Cours');
  assert.equal(baseCode('APSV1160-A'), 'APSV1160'); assert.equal(baseCode('BINV-1010'), 'BINV1010'); assert.equal(baseCode(null), '');
  assert.equal(status({ startdate: 0, enddate: 50 }, 100), 'past'); assert.equal(status({ startdate: 200 }, 100), 'future'); assert.equal(status({ startdate: 5, enddate: 0 }, 100), 'current');
  assert.equal(shape('Anatomie générale'), 'pill'); assert.equal(shape('Programmation Java'), 'blocks'); assert.equal(shape('Tout autre chose'), 'book'); assert.equal(shape('Éthique et déontologie'), 'balance');
  assert.equal(initials('Théorie de la mesure'), 'TM'); assert.ok(paletteIndex('APSV1130') < 8);
});

test('textes', () => {
  assert.equal(decode('L&#39;&eacute;tude &amp; &#x2014; &inconnu;'), "L'étude & — &inconnu;");
  assert.equal(plain('<p>Un</p><script>x</script><p>deux<br>trois</p>'), 'Un\ndeux\ntrois');
  assert.ok(matches('Théorie générale', 'generale theo')); assert.ok(!matches('Théorie', 'mesure'));
  assert.equal(size(1500000), '1,5 Mo'); assert.equal(size(0), ''); assert.equal(extension('a.b.PDF'), 'pdf'); assert.equal(plural(1, 'fichier'), '1 fichier');
});

test('noms de fichiers acceptés par Windows', () => {
  assert.equal(fileName('a<b>:c"/d\\e|f?g*.pdf'), 'a-b--c--d-e-f-g-.pdf');
  assert.equal(fileName('Cours 1. '), 'Cours 1'); assert.equal(fileName('CON.txt'), '_CON.txt'); assert.equal(fileName('..'), 'sans nom');
  assert.ok(fileName(`${'x'.repeat(300)}.pdf`).length < 100); assert.ok(fileName(`${'x'.repeat(300)}.pdf`).endsWith('.pdf'));
});

test('horaire : vraies données publiques de Vinci', () => {
  const term = parseCalendar(sample('semestre'), ['1APS G1']);
  assert.ok(term.length > 150, `${term.length} séances`);
  assert.equal(new Set(term.map((l) => l.id)).size, term.length);
  assert.ok(term.every((l) => l.title && !/[<>]/.test(l.title) && !Number.isNaN(+new Date(l.start))));
  assert.ok(term.filter((l) => /hiver|automne/i.test(l.title)).every((l) => l.off) && term.some((l) => /hiver/i.test(l.title)));
  assert.equal(parseEvent({ id: 1, start: 'a', end: 'b', modules: ['X1000'], description: 'X1000 [A]\r\n<br />\r\nÉvaluation orale' }).exam, true);
  assert.ok(term.some((l) => l.rooms.length) && term.some((l) => l.off));
  assert.ok(term.filter((l) => !l.off && !l.allDay).every((l) => l.end > l.start));
  const exams = parseCalendar(sample('examens'), ['1BBM']).filter((l) => l.exam);
  assert.ok(exams.length > 0);
  assert.ok(exams.some((l) => l.title === 'Physique 1'));
  const split = term.filter((l) => l.parts);
  assert.ok(split.length > 0 && split.every((l) => l.parts.length > 1 && l.rooms.length));
  assert.ok(exams.every((l) => l.codes.length && l.title !== 'Séance'));
  assert.ok(parseCalendar(sample('semaine'), ['1AJE G1']).length > 0);
  assert.deepEqual(parseCalendar({ error: 1 }, []), []);
  assert.equal(parseEvent({ id: 1, start: '2026-09-28T00:00:00', end: null, description: 'HE Congés légaux', eventCategory: 'HE Congés légaux' }).off, true);
});

test('dates', () => {
  const d = new Date(2026, 11, 25, 15);
  assert.equal(isoDay(monday(d)), '2026-12-21'); assert.equal(isoDay(monday(new Date(2026, 11, 27))), '2026-12-21'); assert.equal(isoDay(addDays(d, 7)), '2027-01-01');
  assert.match(countdown(addDays(new Date(), 1)), /demain/i); assert.match(dayTitle(new Date()), /aujourd/i); assert.ok(relative(addDays(new Date(), 3))); assert.ok(weekTitle(monday(d)));
});

test("réponse de connexion : seulement celle qu'on a demandée", () => {
  const base = 'https://moodle.vinci.be', make = (pass, tok, scheme = 'studia') => `${scheme}://token=${Buffer.from(`${createHash('md5').update(base + pass).digest('hex')}:::${tok}:::prive`).toString('base64')}`, tok = 'a'.repeat(32);
  assert.equal(readToken(make('123', tok), base, '123'), tok); assert.equal(readToken(make('123', tok, 'moodlemobile'), base, '123'), tok); assert.equal(readToken(encodeURI(make('123', tok)), base, '123'), tok);
  assert.equal(readToken(make('999', tok), base, '123'), null); assert.equal(readToken(make('123', 'nope!'), base, '123'), null);
  assert.equal(readToken('https://moodle.vinci.be/login/index.php', base, '123'), null); assert.equal(readToken(undefined, base, '1'), null);
});

test("la clé ne part que vers l'école", async () => {
  const m = new Moodle({ base: 'https://moodle.vinci.be', fetch: null, token: () => 'SECRET', renew: async () => null });
  assert.equal(m.fileURL('https://moodle.vinci.be/pluginfile.php/1/a.pdf?forcedownload=1'), 'https://moodle.vinci.be/webservice/pluginfile.php/1/a.pdf?forcedownload=1&token=SECRET');
  for (const u of ['https://moodle.vinci.be.evil.com/pluginfile.php/1', 'http://moodle.vinci.be/pluginfile.php/1', 'https://drive.google.com/x', 'https://moodle.vinci.be/login/index.php', 'x']) assert.ok(!m.fileURL(u).includes('SECRET'), u);
});

test('fichiers : même nom, copies annotées, nouvelles versions', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studia-')), lib = new Library({ index: path.join(dir, 'i.json'), root: path.join(dir, 'F') });
  const put = (f, text) => { const dest = lib.reserve(f, 'Cours: A'), tmp = path.join(dir, 't'); fs.writeFileSync(tmp, text); return lib.install(tmp, f, dest); };
  const a = { filename: 'Copie.pdf', fileurl: 'https://x/pluginfile.php/1/Copie.pdf', filesize: 3, timemodified: 100 }, b = { ...a, fileurl: 'https://x/pluginfile.php/2/copie.PDF', filename: 'copie.PDF' };
  assert.equal(lib.state(a, 'Cours: A'), 'missing'); assert.equal(put(a, 'AAA'), null); assert.equal(put(b, 'BBB'), null);
  assert.notEqual(lib.path(a, 'Cours: A').toLowerCase(), lib.path(b, 'Cours: A').toLowerCase());
  assert.equal(lib.state(a, 'Cours: A'), 'current'); assert.equal(lib.state({ ...a, timemodified: 200 }, 'Cours: A'), 'outdated');
  assert.equal(put({ ...a, timemodified: 200 }, 'AAAA'), null, 'jamais touché : remplacé');
  fs.writeFileSync(lib.path(a, 'Cours: A'), 'mes notes à moi');
  assert.match(put({ ...a, timemodified: 300 }, 'V3'), /ma version/);
  assert.equal(new Library({ index: path.join(dir, 'i.json'), root: path.join(dir, 'F') }).state({ ...a, timemodified: 300 }, 'Cours: A'), 'current');
  fs.rmSync(dir, { recursive: true });
});

test('chemins assez courts pour Windows', () => {
  const lib = new Library({ index: '/rien/i.json', root: '/F' }), long = 'Très long nom de cours ou de document '.repeat(8);
  assert.ok(lib.path({ filename: `${long}.pdf`, filepath: `/${long}/`, fileurl: 'https://x/pluginfile.php/1/a' }, long).length < 200);
});

test("éditeur de code trouvé sur un PC", () => {
  const env = { LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local', ProgramFiles: 'C:\\Program Files', SystemRoot: 'C:\\Windows' };
  const e = findEditor(env, (p) => /pycharm64|Code\.exe/.test(p), (d) => (d === 'C:\\Program Files\\JetBrains' ? ['PyCharm 2026.1', 'PyCharm 2026.3'] : []));
  assert.equal(e.python, 'C:\\Program Files\\JetBrains\\PyCharm 2026.3\\bin\\pycharm64.exe'); assert.ok(e.any.endsWith('Code.exe'));
  assert.equal(findEditor(env, () => false, () => []).last, 'C:\\Windows\\System32\\notepad.exe');
});

test('un programme ne se lance jamais tout seul', () => {
  for (const f of ['a.exe', 'a.bat', 'a.ps1', 'a.msi', 'a.vbs', 'a.lnk', 'a.scr', 'a.cmd', 'a.jar', 'a.hta', 'a.js', 'a.py']) assert.notEqual(kindOf(f), 'document', f);
  for (const f of ['a.pdf', 'a.docx', 'a.zip', 'a.png', 'a.mp4']) assert.equal(kindOf(f), 'document', f);
});
