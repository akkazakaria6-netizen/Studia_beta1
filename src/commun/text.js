/** Small text helpers shared by the app and its window. No DOM, no Node: usable (and tested) anywhere. */

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', ccedil: 'ç',
  ocirc: 'ô', ouml: 'ö', icirc: 'î', iuml: 'ï', ugrave: 'ù', ucirc: 'û', uuml: 'ü', oelig: 'œ', Eacute: 'É', Egrave: 'È', Agrave: 'À',
  Ccedil: 'Ç', euro: '€', deg: '°', bull: '•', middot: '·', times: '×', rarr: '→', larr: '←', shy: '',
};

export function decode(s) {
  return String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e) => {
    if (e[0] !== '#') return Object.hasOwn(NAMED, e) ? NAMED[e] : all;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
  });
}

/** Readable text of an HTML fragment. */
export function plain(html) {
  return decode(String(html ?? '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, ''))
    .replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** For searches: no accents, no capitals. */
export const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function matches(text, query) {
  const t = fold(text);
  return fold(query).split(/\s+/).filter(Boolean).every((w) => t.includes(w));
}

export const plural = (n, one, many = one + 's') => `${n} ${n > 1 ? many : one}`;

export function size(bytes) {
  if (!(bytes > 0)) return '';
  const units = ['octets', 'Ko', 'Mo', 'Go'];
  let i = 0, v = bytes;
  while (v >= 1000 && i < 3) { v /= 1000; i++; }
  return `${v.toLocaleString('fr-BE', { maximumFractionDigits: i > 1 ? 1 : 0 })} ${units[i]}`;
}

export const extension = (name) => (/\.([a-z0-9]{1,8})$/i.exec(name ?? '')?.[1] ?? '').toLowerCase();

/** A name Windows accepts: no reserved character, no trailing dot or space, no device name, not too long. */
export function fileName(name, max = 80) {
  let s = String(name ?? '').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  const ext = extension(s), stem = ext ? s.slice(0, -ext.length - 1) : s;
  s = stem.slice(0, max).replace(/[. ]+$/, '') + (ext ? `.${ext}` : '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(s)) s = `_${s}`;
  return s.replace(/^\.+/, '') || 'sans nom';
}
