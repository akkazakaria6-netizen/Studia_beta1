import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { describe, status, shape, paletteIndex, initials, baseCode } from '../commun/course.js';
import { MoodleError } from './moodle.js';
import { fileKey } from './library.js';

const HIDDEN = new Set(['label', 'subsection']);
const DAY = 86400;
const EMPTY = { site: null, courses: [], contents: {}, events: [], known: {}, stamps: {}, fresh: {}, updated: {}, bookmarks: [], seenDue: [], lastSync: null, groups: [], lessons: [], timetableAt: null };

const wantedFields = (m) => ({
  id: m.id, name: m.name, modname: m.modname, instance: m.instance, url: m.url, description: m.description, visible: m.uservisible !== false,
  files: (m.contents ?? []).filter((c) => c.type === 'file').sort((a, b) => (m.modname === 'resource' ? (b.sortorder ?? 0) - (a.sortorder ?? 0) : 0)).map(({ filename, filepath, fileurl, filesize, timemodified }) => ({ filename, filepath, fileurl, filesize, timemodified })),
  link: m.contents?.find((c) => c.type === 'url')?.fileurl ?? null,
});

async function pool(items, width, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(width, queue.length) }, async () => { while (queue.length) await work(queue.shift()); }));
}

/** Everything the app knows. Lives in the main process; the window only shows it. Emits 'change' and 'news'. */
export class Store extends EventEmitter {
  #file; #saving = null; #account = 0; #fetched = new Map(); #memo = new Map(); #renewal = null; #lastTry = 0; #timetableTry = 0;

  constructor({ folder, moodle, timetable, library, keys, signIn }) {
    super();
    Object.assign(this, { moodle, timetable, library, keys, signIn });
    this.#file = path.join(folder, 'donnees.json');
    this.data = { ...structuredClone(EMPTY) };
    try { this.data = { ...this.data, ...JSON.parse(fs.readFileSync(this.#file, 'utf8')) }; } catch { /* first launch, or a damaged file: everything comes back with the next sync */ }
    this.ui = { syncing: false, offline: false, warning: null, connection: 'ok', refreshing: [], failed: {}, timetableError: null };
    if (!keys.get() && this.data.site) this.ui.connection = 'needsLogin';
  }

  get token() { return this.keys.get(); }
  get hasAccount() { return !!(this.token || this.data.site); }

  // Saving and telling

  changed({ save = true } = {}) {
    if (save) { clearTimeout(this.#saving); this.#saving = setTimeout(() => this.saveNow(), 800); }
    this.emit('change');
  }

  saveNow() {
    clearTimeout(this.#saving); this.#saving = null;
    if (!this.data.site) return;
    fs.mkdirSync(path.dirname(this.#file), { recursive: true });
    fs.writeFileSync(`${this.#file}.tmp`, JSON.stringify(this.data)); fs.renameSync(`${this.#file}.tmp`, this.#file);
  }

  /** What the window needs, without the contents of the courses. */
  snapshot() {
    const d = this.data, now = Date.now() / 1000;
    const byCode = new Map();
    const courses = d.courses.map((c) => {
      const x = describe(c), key = x.code || x.title;
      const course = { id: c.id, ...x, status: status(c, now), hidden: !!c.hidden, favourite: !!c.isfavourite, lastaccess: c.lastaccess ?? 0, progress: c.progress ?? null,
        palette: paletteIndex(key), shape: shape(x.title), initials: initials(x.title), url: `${this.moodle.base}/course/view.php?id=${c.id}`,
        fresh: d.fresh[c.id] ?? [], updated: d.updated[c.id] ?? [], loaded: !!d.contents[c.id] };
      for (const code of [x.code, ...(`${c.shortname ?? ''} ${c.fullname ?? ''}`.match(/\b[A-Z]{2,5}-?[A-Z]?\d{3,5}\b/g) ?? [])]) {
        const b = baseCode(code); if (b && (course.status === 'current' || !byCode.has(b))) byCode.set(b, c.id);
      }
      return course;
    });
    const lessons = d.lessons.map((l) => ({ ...l, course: l.codes.map((c) => byCode.get(baseCode(c))).find(Boolean) ?? null }));
    return { ...this.ui, account: this.hasAccount, site: d.site, courses, events: d.events, bookmarks: d.bookmarks, lastSync: d.lastSync, groups: d.groups, lessons, timetableAt: d.timetableAt };
  }

  contents(id) { return this.data.contents[id] ?? null; }
  course(id) { return this.data.courses.find((c) => c.id === id) ?? null; }
  folderOf(id) { const x = describe(this.course(id) ?? {}); return [x.code, x.title].filter(Boolean).join(' – ') + (x.year ? ` (${x.year})` : ''); }

  find(module) {
    for (const [id, sections] of Object.entries(this.data.contents)) for (const s of sections) { const m = s.modules.find((x) => x.id === module); if (m) return { course: Number(id), module: m }; }
    return null;
  }

  // Connection

  adopt(token) { this.keys.set(token); this.ui.connection = 'ok'; }

  /** A new key from the session still open in the app. Null: the student has to sign in. The courses stay in every case. */
  async renew(dead, { force = false } = {}) {
    const token = this.token;
    if (token && token !== dead) return token;                  // already renewed for another request
    if (this.#renewal) return this.#renewal;
    if (!force && this.ui.connection === 'needsLogin' && Date.now() - this.#lastTry < 15 * 60000) return null;
    this.#lastTry = Date.now();
    this.ui.connection = 'renewing'; this.changed({ save: false });
    const account = this.#account;
    this.#renewal = this.signIn.silent().catch(() => ({ needsUser: true })).then((r) => {
      if (account !== this.#account) return null;
      if (r.token && r.token !== dead) { this.adopt(r.token); return r.token; }
      if (this.ui.connection === 'renewing') this.ui.connection = 'needsLogin';
      return this.token !== dead ? this.token : null;
    }).finally(() => { this.#renewal = null; this.changed({ save: false }); });
    return this.#renewal;
  }

  signOut() {
    this.#account++;
    clearTimeout(this.#saving);
    this.keys.set(null);
    this.data = structuredClone(EMPTY); this.#fetched.clear(); this.#memo.clear();
    Object.assign(this.ui, { offline: false, warning: null, connection: 'ok', refreshing: [], failed: {}, timetableError: null });
    fs.rmSync(this.#file, { force: true });
    this.emit('change');
  }

  // Sync

  /** @returns {Promise<string|null>} a sentence to show, for a sync the student asked for */
  async sync({ manual = false } = {}) {
    if (!this.hasAccount || this.ui.syncing) return null;
    this.ui.syncing = true; this.changed({ save: false });
    const account = this.#account;
    try {
      if (!this.token && !(await this.renew(null, { force: manual }))) return null;
      const site = await this.moodle.call('core_webservice_get_site_info');
      const list = await this.moodle.call('core_enrol_get_users_courses', { userid: site.userid });
      if (account !== this.#account) return null;
      if (this.data.site && this.data.site.userid !== site.userid) { this.data = structuredClone(EMPTY); this.#fetched.clear(); this.#memo.clear(); }     // another student on this PC
      const d = this.data;
      d.site = { userid: site.userid, fullname: site.fullname, firstname: site.firstname };
      d.courses = list.map(({ id, shortname, fullname, displayname, startdate, enddate, isfavourite, hidden, progress, lastaccess, completed }) =>
        ({ id, shortname, fullname, displayname, startdate, enddate, isfavourite, hidden, progress, lastaccess, completed }));
      const enrolled = new Set(d.courses.map((c) => String(c.id)));
      for (const part of ['contents', 'known', 'fresh', 'updated']) for (const id of Object.keys(d[part])) if (!enrolled.has(id)) delete d[part][id];
      this.changed();

      // Old courses load when they are opened. Four at a time: a click never waits behind dozens of requests.
      const now = Date.now() / 1000, active = d.courses.filter((c) => !c.hidden && (status(c, now) !== 'past' || c.isfavourite)).map((c) => c.id);
      const added = [];
      let missing = 0, events = true;
      await Promise.all([
        pool(active, 4, async (id) => {
          try {
            const sections = await this.moodle.call('core_course_get_contents', { courseid: id });
            if (account !== this.#account) return;
            const n = this.#absorb(id, sections);
            if (n) added.push({ course: id, count: n });
          } catch (e) { if (e.kind === 'token') throw e; missing++; }
        }),
        this.moodle.call('core_calendar_get_action_events_by_timesort', { timesortfrom: Math.floor(now) - 7 * DAY, limitnum: 50 }).then((r) => {
          if (account !== this.#account) return;
          d.events = r.events.map((e) => ({ id: e.id, name: e.name, timesort: e.timesort, url: e.url ?? e.action?.url ?? null, course: e.course?.id ?? null, courseName: e.course?.fullname ?? '' })).sort((a, b) => a.timesort - b.timesort);
        }, (e) => { if (e.kind === 'token') throw e; events = false; }),
      ]);
      if (account !== this.#account) return null;
      const issues = [events ? null : 'échéances indisponibles', missing ? `${missing} cours non actualisé${missing > 1 ? 's' : ''}` : null].filter(Boolean);
      this.ui.warning = issues.length ? `Synchronisation partielle : ${issues.join(', ')}.` : null;
      this.ui.offline = false; this.ui.connection = 'ok';
      d.lastSync = Date.now();
      if (added.length) this.emit('news', added);
      this.refreshTimetable({ force: manual });
      return null;
    } catch (e) {
      if (account !== this.#account || e.kind === 'token') { this.ui.warning = null; return null; }        // the banner offers to reconnect
      this.ui.offline = e.kind === 'offline';
      this.ui.warning = this.ui.offline ? 'Hors connexion : les informations peuvent dater.' : 'Ton école ne répond pas : les informations peuvent dater.';
      return manual || !this.data.lastSync ? (e instanceof MoodleError ? e.message : 'Une erreur est survenue.') : null;
    } finally { this.ui.syncing = false; this.changed(); }
  }

  /** Keeps the new contents and marks what is new, or changed by the teacher. */
  #absorb(id, raw) {
    const d = this.data;
    const sections = raw.filter((s) => s.uservisible !== false).map((s) => ({ id: s.id, name: s.name, summary: s.summary ?? '', component: s.component ?? null, itemid: s.itemid ?? null, modules: s.modules.map(wantedFields) }));
    const modules = sections.flatMap((s) => s.modules).filter((m) => m.visible && !HIDDEN.has(m.modname)), ids = new Set(modules.map((m) => m.id));
    const known = d.known[id] && new Set(d.known[id]), fresh = [], changed = [];
    for (const m of modules) {
      const stamp = Math.max(0, ...m.files.map((f) => f.timemodified ?? 0));
      if (known && !known.has(m.id)) fresh.push(m.id);
      else if (known && stamp > (d.stamps[m.id] ?? Infinity)) changed.push(m.id);
      d.stamps[m.id] = stamp;
    }
    d.known[id] = [...ids];
    const now = new Set([...(d.fresh[id] ?? []), ...fresh].filter((m) => ids.has(m)));
    d.fresh[id] = [...now];
    d.updated[id] = [...new Set([...(d.updated[id] ?? []), ...changed])].filter((m) => ids.has(m) && !now.has(m));
    d.contents[id] = sections;
    this.#fetched.set(id, Date.now());
    delete this.ui.failed[id];
    this.emit('contents', id);
    return fresh.length + changed.length;
  }

  async refreshCourse(id, { force = false } = {}) {
    if (!this.course(id) || this.ui.refreshing.includes(id) || (!force && Date.now() - (this.#fetched.get(id) ?? 0) < 600000)) return;
    const account = this.#account;
    this.ui.refreshing.push(id); this.changed({ save: false });
    try {
      const sections = await this.moodle.call('core_course_get_contents', { courseid: id });
      if (account === this.#account) this.#absorb(id, sections);
    } catch (e) { this.ui.failed[id] = e.message; } finally { this.ui.refreshing = this.ui.refreshing.filter((x) => x !== id); this.changed(); }
  }

  markSeen(course, module = null) {
    for (const part of ['fresh', 'updated']) if (this.data[part][course]) this.data[part][course] = module === null ? [] : this.data[part][course].filter((m) => m !== module);
    this.changed();
  }

  toggleBookmark(module) {
    const b = this.data.bookmarks;
    this.data.bookmarks = b.includes(module) ? b.filter((m) => m !== module) : [...b, module];
    this.changed();
  }

  async toggleFavourite(id) {
    const c = this.course(id);
    if (!c) return;
    c.isfavourite = !c.isfavourite; this.changed();
    try {
      const r = await this.moodle.call('core_course_set_favourite_courses', { 'courses[0][id]': id, 'courses[0][favourite]': c.isfavourite ? 1 : 0 });
      if (r?.warnings?.length) throw new MoodleError('server', "Ton école n'a pas enregistré ce favori.");
    } catch (e) { c.isfavourite = !c.isfavourite; this.changed(); throw e; }
  }

  // Pages read on demand: shown at once from memory when already read, then refreshed

  async #read(key, work) {
    const account = this.#account;
    const fresh = await work();
    if (account === this.#account) this.#memo.set(key, fresh);
    return fresh;
  }
  remembered(key) { return this.#memo.get(key) ?? null; }

  assignment(course, module) {
    return this.#read(`assign-${module}`, async () => {
      const r = await this.moodle.call('mod_assign_get_assignments', { 'courseids[0]': course });
      const a = r.courses.flatMap((c) => c.assignments).find((x) => x.cmid === module);
      if (!a) throw new MoodleError('server', 'Devoir introuvable.');
      const pick = ({ filename, filepath, fileurl, filesize, timemodified }) => ({ filename, filepath, fileurl, filesize, timemodified });
      let submission = null, statusError = null;
      try {
        const s = await this.moodle.call('mod_assign_get_submission_status', { assignid: a.id });
        const attempt = s.lastattempt, sub = attempt?.teamsubmission ?? attempt?.submission, areas = (sub?.plugins ?? []);
        submission = attempt ? {
          status: sub?.status ?? 'new', graded: ['graded', 'released'].includes(attempt.gradingstatus), team: !!attempt.teamsubmission, modified: sub?.timemodified ?? 0, locked: !!attempt.locked,
          extension: attempt.extensionduedate ?? 0, canEdit: !!attempt.canedit,
          files: areas.flatMap((p) => p.fileareas ?? []).flatMap((x) => x.files ?? []).map(pick), texts: areas.flatMap((p) => p.editorfields ?? []).map((e) => e.text).filter(Boolean),
          grade: s.feedback?.gradefordisplay ?? null, comments: (s.feedback?.plugins ?? []).flatMap((p) => p.editorfields ?? []).map((e) => e.text).filter(Boolean),
          feedbackFiles: (s.feedback?.plugins ?? []).flatMap((p) => p.fileareas ?? []).flatMap((x) => x.files ?? []).map(pick),
        } : null;
      } catch (e) { statusError = e.message; }
      return { name: a.name, intro: a.intro ?? '', due: a.duedate ?? 0, opens: a.allowsubmissionsfromdate ?? 0, cutoff: a.cutoffdate ?? 0, files: [...(a.introfiles ?? []), ...(a.introattachments ?? [])].map(pick), submission, statusError };
    });
  }

  forum(id) {
    return this.#read(`forum-${id}`, async () => (await this.moodle.call('mod_forum_get_forum_discussions', { forumid: id, perpage: 50 })).discussions.map((d) => ({
      id: d.discussion ?? d.id, title: d.name, author: d.userfullname ?? '', date: d.timemodified ?? d.created ?? 0, replies: d.numreplies ?? 0, message: d.message ?? '', pinned: !!d.pinned })));
  }

  discussion(id) {
    return this.#read(`posts-${id}`, async () => (await this.moodle.call('mod_forum_get_discussion_posts', { discussionid: id, sortby: 'created', sortdirection: 'ASC' })).posts.map((p) => ({
      id: p.id, author: p.author?.fullname ?? '', date: p.timecreated ?? 0, message: p.message ?? '',
      files: (p.attachments ?? []).map((f) => ({ filename: f.filename, filepath: f.filepath, fileurl: f.fileurl ?? f.url, filesize: f.filesize, timemodified: f.timemodified })) })));
  }

  page(course, module) {
    return this.#read(`page-${module}`, async () => (await this.moodle.call('mod_page_get_pages_by_courses', { 'courseids[0]': course })).pages.find((p) => p.coursemodule === module)?.content ?? '');
  }

  grades(course) {
    return this.#read(`grades-${course}`, async () => {
      const r = await this.moodle.call('gradereport_user_get_grade_items', { courseid: course, userid: this.data.site.userid });
      return (r.usergrades?.[0]?.gradeitems ?? []).map((g) => ({ name: g.itemname ?? '', type: g.itemtype, grade: g.graderaw ?? null, text: g.gradeformatted ?? '', max: g.grademax ?? null, date: g.gradedategraded ?? 0, feedback: g.feedback ?? '' }));
    });
  }

  // Timetable

  setGroups(groups) {
    const same = groups.join() === this.data.groups.join();
    this.data.groups = groups;
    if (!groups.length) { this.data.lessons = []; this.data.timetableAt = null; this.ui.timetableError = null; }
    this.changed();
    return same ? null : this.refreshTimetable({ force: true });
  }

  /** The timetable is public: at most every six hours alone, and never twice in the same minute. */
  async refreshTimetable({ force = false } = {}) {
    const d = this.data, groups = d.groups, now = Date.now();
    if (!groups.length || (now - (d.timetableAt ?? 0) < 6 * 3600000 && !force)) return;
    if (now - this.#timetableTry < 60000 && d.timetableAt && this.#lastGroups === groups.join()) return;
    this.#timetableTry = now; this.#lastGroups = groups.join();
    try {
      const lessons = await this.timetable.lessons(groups);
      if (this.data !== d || d.groups !== groups) return;
      d.lessons = lessons; d.timetableAt = Date.now(); this.ui.timetableError = null;
    } catch (e) { this.ui.timetableError = e.message; }
    this.changed();
  }
  #lastGroups = '';

  /** Deadlines and exams of the next 24 hours, each announced once. */
  due(now = Date.now()) {
    const d = this.data, soon = (t) => t > now && t - now < 24 * 3600000, out = [];
    for (const e of d.events) if (soon(e.timesort * 1000)) out.push({ key: `e${e.id}-${e.timesort}`, title: e.name, at: e.timesort * 1000, exam: false });
    for (const l of d.lessons) if (l.exam && soon(+new Date(l.start))) out.push({ key: `x${l.id}-${l.start}`, title: l.title, at: +new Date(l.start), exam: true });
    const fresh = out.filter((x) => !d.seenDue.includes(x.key));
    if (fresh.length) { d.seenDue = [...d.seenDue, ...fresh.map((x) => x.key)].slice(-200); this.changed(); }
    return fresh;
  }

  fileState(file, course) { return this.library.state(file, this.folderOf(course)); }
  static key = fileKey;
}
