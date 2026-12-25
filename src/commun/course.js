import { decode, fold } from './text.js';

/** APSV1130, BINV-1010, MATH-F323… */
const CODE = /\b[A-Z]{2,5}-?[A-Z]?\d{3,5}(?:-[A-Z0-9]{1,2})?\b/;
const YEAR = /\b(20\d\d)\s*[-/_]?\s*(20\d\d|\d\d)\b/;

/** The year written in a name, "2026-27", or null. */
function yearIn(s) {
  const m = YEAR.exec(s);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2].slice(-2));
  return (a + 1) % 100 === b ? { tag: `${a}-${String(b).padStart(2, '0')}`, text: m[0] } : null;
}

/** Code, title and year of a course, whatever way the teachers named it. */
export function describe(course) {
  const full = decode(course.fullname ?? course.displayname ?? '').replace(/\s+/g, ' ').trim();
  const short = decode(course.shortname ?? '').trim();
  const year = yearIn(full) ?? yearIn(short);
  let title = year ? full.replace(year.text, ' ') : full;
  const code = CODE.exec(full)?.[0] ?? CODE.exec(short)?.[0] ?? '';
  if (code) title = title.replace(code, ' ');
  title = title.replace(/[([{]\s*[)\]}]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:|–—_./-]+|[\s:|–—_/-]+$/g, '').trim();
  let tag = year?.tag ?? null;
  if (!tag && course.startdate > 0) {
    const d = new Date(course.startdate * 1000), y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
    tag = `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
  }
  return { code: code || (short.length <= 18 && short !== full ? short : ''), title: title || full || short || 'Cours', year: tag };
}

/** The part shared by "APSV1130-A" and "APSV1130": links a lesson of the timetable to its course. */
export const baseCode = (code) => (/^[A-Z]{2,5}-?[A-Z]?\d{3,5}/.exec(String(code ?? '').toUpperCase())?.[0] ?? '').replace('-', '');

export function status(course, now = Date.now() / 1000) {
  if (course.startdate > now) return 'future';
  if ((course.enddate > 0 && course.enddate < now) || course.completed === true) return 'past';
  return 'current';
}

export const PALETTES = [['#FA5C59', '#DB2666'], ['#33B878', '#0D8580'], ['#548CFF', '#664DF2'], ['#FFA333', '#F56629'],
  ['#9E61FA', '#DB4DCC'], ['#1ABDDB', '#2975E6'], ['#F2549E', '#FA8C66'], ['#5C6B8C', '#2E3854']];

export function paletteIndex(key) {
  let h = 2166136261;
  for (const c of new TextEncoder().encode(key)) h = Math.imul(h ^ c, 16777619) >>> 0;
  return h % PALETTES.length;
}

const SHAPES = [
  ['anatom|physiolog|soin|infirm|sante|patholog|pharmac|medic|clinique|hygien|premiers secours|nutrition|dietet|audio|orthop|kine', 'pill'],
  ['bioch|chim|biolog|microb|phys|mecan|thermo|imagerie|radio', 'atom'],
  ['reseau|simulation|systeme|securite|cloud|telecom', 'network'],
  ['program|algorithm|informat|web|logiciel|developp|donnees|java|python|sql', 'blocks'],
  ['statist|probab|econom|financ|compta|gestion|marketing', 'bars'],
  ['droit|ethi|deontolog|legislat|philosoph|societ|sociolog|citoyen', 'balance'],
  ['anglais|english|neerlandais|nederlands|langue|communicat|logop|langage|francais|litterat|orthophon', 'bubble'],
  ['math|algebr|geometr|calcul|analyse numer', 'crystal'],
  ['psycho|neuro|developpement|cogni', 'knot'],
  ['mouvement|sport|educ.*phys|motric|ergo', 'torus'],
];

/** Which 3D object goes with a course. */
export function shape(title) {
  const t = fold(title);
  return SHAPES.find(([words]) => new RegExp(`(^|[^a-z])(${words})`).test(t))?.[1] ?? 'book';
}

/** Initials for the small coloured square. */
export function initials(title) {
  const words = title.split(/[^\p{L}\d]+/u).filter((w) => w.length > 2 || /^\d+$/.test(w));
  return ((words[0]?.[0] ?? title[0] ?? '?') + (words[1]?.[0] ?? '')).toUpperCase();
}
