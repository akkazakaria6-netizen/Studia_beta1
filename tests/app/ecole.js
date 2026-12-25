import http from 'node:http';
import fs from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';

/** A pretend MooVin' and a pretend timetable (fed with Vinci's real public data), to test the app without an account. */
export async function school() {
  const now = Math.floor(Date.now() / 1000), H = 3600, D = 24 * H, S = { tokens: new Set(), sessions: new Set(), down: false, calls: [], leaks: [], delay: 0, version: 1, extra: false, logins: 0, brokenCourse: 0 };
  const read = (n) => JSON.parse(fs.readFileSync(new URL(`../exemples/${n}.json`, import.meta.url), 'utf8'));
  let base = '';
  const file = (id, name, kb, extra = {}) => ({ type: 'file', filename: name, filepath: '/', fileurl: `${base}/webservice/pluginfile.php/${id}/mod_resource/content/${S.version}/${encodeURIComponent(name)}?forcedownload=1`, filesize: kb * 1000, timemodified: now - 9 * D + (id === 501 ? S.version * D : 0), sortorder: 0, ...extra });
  const mod = (id, name, modname, more = {}) => ({ id, name, modname, instance: id + 1000, url: `${base}/mod/${modname}/view.php?id=${id}`, uservisible: true, ...more });
  const course = (id, code, name, more = {}) => ({ id, shortname: `${code}_2627`, fullname: `${code} - ${name}`, displayname: name, startdate: now - 100 * D, enddate: now + 160 * D, isfavourite: false, hidden: false, progress: 40, lastaccess: now - id * H, ...more });
  const courses = () => [course(1, 'APSV1181', 'Anatomie g&eacute;n&eacute;rale'), course(2, 'BBMV1260', 'Math&eacute;matiques'), course(3, 'BBMV1240', 'Physique 1'), course(4, 'BINV1010', 'Programmation Java : bases', { isfavourite: true }), course(5, 'APSV1190', 'Statistiques 1'),
    course(6, 'APSV1210', 'Anglais et psycholinguistique'), course(7, 'APSV1010', 'Psychologie du d&eacute;veloppement', { startdate: now - 500 * D, enddate: now - 200 * D }), course(8, 'ESPACE', 'Espace étudiants', { startdate: now + 40 * D })];
  const contents = (id) => id === 1 ? [
    { id: 10, name: 'Bienvenue', summary: `<p>Bonjour, voici le cours d'<b>anatomie</b>. <a href="${base}/mod/page/view.php?id=505">Le plan du cours</a>.</p><script>document.title='PIRATE'</script><img src="x" onerror="document.title='PIRATE'"><img src="${base}/webservice/pluginfile.php/9/course/section/1/image.png" width="60"><iframe src="https://www.youtube.com/embed/x"></iframe>`, modules: [mod(500, 'Annonces', 'forum'), mod(501, 'Syllabus d&rsquo;anatomie', 'resource', { contents: [file(501, 'Syllabus.pdf', 2400)] }), mod(505, 'Plan du cours', 'page'), mod(509, 'x', 'label', { description: '<h4>Important</h4><p>Le labo est au <b>CH43</b>.</p>' })] },
    { id: 11, name: 'Chapitre 1 : le squelette', summary: '', modules: [mod(502, 'Diapositives du chapitre 1', 'resource', { contents: [file(502, 'Copie.pdf', 900)] }), mod(503, 'Diapositives (version à trous)', 'resource', { contents: [file(503, 'Copie.pdf', 700)] }), mod(504, 'Exercices et corrigés', 'folder', { contents: [file(504, 'Exercice 1.pdf', 80), file(5041, 'corrige.py', 3), file(5042, 'Tableau.xlsx', 40, { filepath: '/Annexes/' })] }), mod(506, 'Vidéo : les os du crâne', 'url', { contents: [{ type: 'url', filename: 'v', fileurl: 'https://www.youtube.com/watch?v=x' }] }), mod(507, 'Rapport de laboratoire', 'assign'), mod(508, 'Test du chapitre 1', 'quiz'), mod(520, 'Révisions', 'subsection', { instance: 77 }), mod(599, 'Document réservé au prof', 'resource', { uservisible: false, contents: [file(599, 'Secret.pdf', 5)] })] },
    ...(S.extra ? [{ id: 13, name: 'Chapitre 2', summary: '', modules: [mod(530, 'Nouveau chapitre', 'resource', { contents: [file(530, 'Chapitre 2.pdf', 300)] })] }] : []),
    { id: 12, name: 'Révisions', component: 'mod_subsection', itemid: 77, summary: '<p>Pour préparer l’examen.</p>', modules: [mod(521, 'Questions des années passées', 'resource', { contents: [file(521, 'Questions.docx', 60)] })] }] :
    [{ id: id * 100, name: 'Général', summary: '', modules: [mod(id * 1000, `Document du cours ${id}`, 'resource', { contents: [file(id * 1000, `Document ${id}.pdf`, 120)] })] }];
  const html = (res, body, code = 200, headers = {}) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', ...headers }); res.end(`<!doctype html><title>MooVin' (test)</title>${body}`); };
  const user = { userid: 42, fullname: 'Camille Dupont', firstname: 'Camille' };
  const answer = (fn, p) => {
    if (fn === 'core_webservice_get_site_info') return user;
    if (fn === 'core_enrol_get_users_courses') return courses();
    if (fn === 'core_course_get_contents') { const id = Number(p.get('courseid')); return id === S.brokenCourse ? { exception: 'x', errorcode: 'requireloginerror', message: 'Cours indisponible' } : contents(id); }
    if (fn === 'core_calendar_get_action_events_by_timesort') return { events: [{ id: 1, name: 'Rapport de laboratoire est &agrave; rendre', timesort: now + 20 * H, url: `${base}/mod/assign/view.php?id=507`, course: { id: 1, fullname: 'Anatomie' } }, { id: 2, name: 'Test sur Moodle', timesort: now + 3 * D, url: `${base}/mod/quiz/view.php?id=508`, course: { id: 1, fullname: 'Anatomie' } }, { id: 3, name: 'Projet Java', timesort: now + 12 * D, url: null, course: { id: 4, fullname: 'Java' } }, { id: 4, name: 'Exercice en retard', timesort: now - 2 * D, url: null, course: { id: 2, fullname: 'Math' } }] };
    if (fn === 'core_course_set_favourite_courses') return { warnings: [] };
    if (fn === 'mod_assign_get_assignments') return { courses: [{ id: 1, assignments: [{ id: 9, cmid: 507, name: 'Rapport de laboratoire', intro: '<p>Rends un <b>PDF</b> de 5 pages.</p>', duedate: now + 20 * H, allowsubmissionsfromdate: 0, cutoffdate: now + 3 * D, introattachments: [file(700, 'Consignes.pdf', 50)] }] }] };
    if (fn === 'mod_assign_get_submission_status') return { lastattempt: { teamsubmission: { status: 'submitted', timemodified: now - H, plugins: [{ type: 'file', fileareas: [{ files: [file(701, 'Rapport groupe 3.pdf', 800)] }] }] }, submission: { status: 'new' }, gradingstatus: 'graded', canedit: true }, feedback: { gradefordisplay: '15,00&nbsp;/&nbsp;20,00', plugins: [{ editorfields: [{ text: '<p>Bon travail.</p>' }] }] } };
    if (fn === 'mod_forum_get_forum_discussions') return { discussions: [{ id: 80, discussion: 81, name: 'Report du labo de jeudi', userfullname: 'M. Martin', timemodified: now - D, numreplies: 1, message: '<p>Le labo est reporté.</p>', pinned: true }] };
    if (fn === 'mod_forum_get_discussion_posts') return { posts: [{ id: 1, author: { fullname: 'M. Martin' }, timecreated: now - D, message: '<p>Le labo de jeudi est reporté.</p>', attachments: [{ filename: 'Horaire labo.pdf', filepath: '/', url: `${base}/pluginfile.php/81/mod_forum/attachment/1/Horaire%20labo.pdf`, filesize: 30000, timemodified: now - D }] }, { id: 2, author: { fullname: 'Sacha Petit' }, timecreated: now - H, message: '<p>Merci !</p>' }] };
    if (fn === 'mod_page_get_pages_by_courses') return { pages: [{ coursemodule: 505, content: '<h3>Plan</h3><ul><li>Os</li><li>Muscles</li></ul><table><tr><th>Semaine</th><th>Sujet</th></tr><tr><td>1</td><td>Crâne</td></tr></table>' }] };
    if (fn === 'gradereport_user_get_grade_items') return { exception: 'x', errorcode: 'accessexception', message: 'no' };
    return { exception: 'x', errorcode: 'invalidrecord', message: `Fonction inconnue : ${fn}` };
  };

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, base), session = /moodle=(\w+)/.exec(req.headers.cookie ?? '')?.[1], known = S.sessions.has(session);
    let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => setTimeout(() => {
      const p = new URLSearchParams(body), path = decodeURIComponent(u.pathname);
      if (S.down) return html(res, '<h1>Maintenance</h1>', 503);
      if (path === '/webservice/rest/server.php') {
        const fn = p.get('wsfunction'); S.calls.push(fn);
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(S.tokens.has(p.get('wstoken')) ? answer(fn, p) : { exception: 'moodle_exception', errorcode: 'invalidtoken', message: 'Jeton invalide' }));
      }
      if (path === '/admin/tool/mobile/launch.php') {
        if (!known) { S.wants = req.url; return res.writeHead(303, { location: `/faux-microsoft?retour=${encodeURIComponent(req.url)}` }).end(); }
        const t = randomBytes(16).toString('hex'); S.tokens.add(t); S.logins++;
        const key = Buffer.from(`${createHash('md5').update(base + u.searchParams.get('passport')).digest('hex')}:::${t}:::prive`).toString('base64');
        return res.writeHead(303, { location: `${u.searchParams.get('urlscheme')}://token=${key}` }).end();
      }
      if (path === '/faux-microsoft') return html(res, `<h1>Se connecter (fausse page de test)</h1><a id="ok" href="/faux-retour?retour=${encodeURIComponent(u.searchParams.get('retour'))}">Me connecter</a>`);
      if (path === '/faux-retour') { const s = randomBytes(8).toString('hex'); S.sessions.add(s); return res.writeHead(303, { 'set-cookie': `moodle=${s}; Path=/`, location: u.searchParams.get('retour') }).end(); }
      if (path === '/auth/oauth2/login.php') return res.writeHead(303, { location: `/faux-microsoft?retour=${encodeURIComponent('/')}` }).end();
      if (path.startsWith('/webservice/pluginfile.php/')) {
        if (!S.tokens.has(u.searchParams.get('token'))) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"error":"x","errorcode":"invalidtoken"}'); }
        if (path.endsWith('.png')) { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(fs.readFileSync(new URL('../../src/ui/art/pill-0.png', import.meta.url))); }
        const big = path.includes('Syllabus') ? 2400000 : 20000; res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': big });
        let sent = 0; const go = () => { if (sent >= big) return res.end(); const n = Math.min(240000, big - sent); res.write(Buffer.alloc(n, 65)); sent += n; setTimeout(go, big > 1e6 ? 60 : 0); }; return go();
      }
      if (path === '/telechargement') { res.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="Depuis le web.pdf"' }); return res.end('%PDF'); }
      if (path === '/login/index.php') return html(res, `<h1>Connexion</h1><a href="/auth/oauth2/login.php?id=1">Compte Vinci</a>`);
      if (path === '/Home/ReadResourceListItems') { const q = u.searchParams.get('searchTerm').toUpperCase(); res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ results: ['1APS G1', '1APS G2', '1BBM'].filter((g) => g.includes(q)).map((id) => ({ id, text: id, dept: 'Vinci' })) })); }
      if (path === '/Home/GetCalendarData') { const g = p.getAll('federationIds[]'); res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify([...(g.includes('1APS G1') ? read('semestre') : []), ...(g.includes('1BBM') ? read('examens') : [])])); }
      if (!known) return res.writeHead(303, { location: '/login/index.php' }).end();
      return html(res, `<h1>${path === '/' ? 'Accueil' : `Page ${path}${u.search}`}</h1><a id="dl" href="/telechargement">fichier</a>`);
    }, S.delay)); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://localhost:${server.address().port}`;
  // localhost may resolve to ::1 first
  await new Promise((ok) => { const v6 = http.createServer((q, r) => server.emit('request', q, r)); v6.once('error', ok); v6.listen(server.address().port, '::1', ok); });
  return Object.assign(S, { base, close: () => server.close() });
}
