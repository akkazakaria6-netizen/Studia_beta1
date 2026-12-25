import { decode, fold } from './text.js';

const GROUP = /^(\d[A-Z]{2,4}\b.*|[A-Z]{2,5}[\w-]*-S\d+\w?|\(\d+ more\.\.\.\))$/;
/** Tested on folded text: JavaScript's \b does not know accented letters. */
const EXAM = /\b(examens?|evaluations?|interro(gation)?s?|jury|test certificatif)\b/;
const OFF = /\b(conges?|vacances|feries?)\b/;

/**
 * CELCAT describes a lesson as blocks separated by a <br> on its own line:
 * courses, then an optional name ("Evaluation écrite"), the groups, the rooms and a note. Any of them can be missing.
 */
export function parseEvent(e, groups = []) {
  const blocks = String(e.description ?? '').split(/\r?\n\s*<br\s*\/?>\s*\r?\n/i)
    .map((b) => b.split(/<br\s*\/?>|\r?\n/i).map((l) => decode(l.replace(/<[^>]*>/g, '')).trim()).filter(Boolean)).filter((b) => b.length);
  const codes = (e.modules ?? []).map((m) => String(m).trim()).filter(Boolean);
  const titles = [];
  if (codes.length && blocks[0]?.some((l) => codes.some((c) => l.startsWith(c)))) {
    for (const l of blocks.shift()) { const m = /^\S+\s*\[(.+)\]$/.exec(l); titles.push(m ? m[1].trim() : l); }
  }
  const at = blocks.findIndex((b) => b.some((l) => groups.includes(l)) || b.every((l) => GROUP.test(l)));
  let name = '', inGroups = [], rooms = [], note = '';
  if (at >= 0) {
    name = blocks.slice(0, at).flat().join(' · ');
    inGroups = blocks[at].map((l) => l.replace(/^\((\d+) more\.\.\.\)$/, '+ $1 autres'));
    const rest = blocks.slice(at + 1);
    rooms = rest.shift() ?? [];
    note = rest.map((b) => b.join('\n')).join('\n');
  } else {
    name = blocks.shift()?.join(' · ') ?? '';
    rooms = blocks.shift() ?? [];
    note = blocks.map((b) => b.join('\n')).join('\n');
  }
  // "Physique 1 - Théorie" and "Physique 1 : exercices" on one exam are "Physique 1".
  const stems = new Set(titles.map((t) => fold(t.split(/\s+[-–:]\s+/)[0])));
  const title = (titles.length > 1 && stems.size === 1 ? titles[0].split(/\s+[-–:]\s+/)[0] : [...new Set(titles)].slice(0, 2).join(' / ')) || name || (e.eventCategory ?? '').trim() || 'Séance';
  const category = (e.eventCategory ?? '').trim();
  const off = !codes.length && OFF.test(fold(`${name} ${category}`));
  const exam = !off && EXAM.test(fold(`${name} ${category}`)) && codes.length > 0;
  return {
    id: String(e.id), start: e.start, end: e.end ?? null, allDay: !!e.allDay || !e.end, title, name: titles.length ? name : '', codes,
    groups: inGroups, rooms, site: (e.sites ?? []).filter(Boolean).join(', '), note, exam, off,
  };
}

/** Several groups can share a lesson: keep it once, in order. */
export function parseCalendar(events, groups) {
  const seen = new Map();
  for (const e of Array.isArray(events) ? events : []) if (e?.start && !seen.has(String(e.id))) seen.set(String(e.id), parseEvent(e, groups));
  // One exam held in several rooms, by family name ("DERU à MOO"): one entry, with its rooms listed in parts.
  const exams = new Map();
  for (const l of [...seen.values()]) {
    if (!l.exam) continue;
    const key = `${l.start}|${l.end}|${[...l.codes].sort().join()}`, first = exams.get(key);
    if (!first) { exams.set(key, l); continue; }
    first.parts ??= [{ name: first.name, rooms: first.rooms }];
    first.parts.push({ name: l.name, rooms: l.rooms });
    first.rooms = [...new Set([...first.rooms, ...l.rooms])]; first.groups = [...new Set([...first.groups, ...l.groups])]; first.name = 'Local selon ton nom';
    if (l.note && !first.note.includes(l.note)) first.note = [first.note, l.note].filter(Boolean).join('\n');
    seen.delete(l.id);
  }
  for (const l of seen.values()) l.parts?.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return [...seen.values()].sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}
