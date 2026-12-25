/** Line icons drawn for the app, on a 24 × 24 grid. */
const D = {
  home: 'M4 11.5 12 4.5l8 7M6 10v9.5h4.5V14h3v5.5H18V10', calendar: 'M5 6.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1ZM4 10.5h16M8 4v4M16 4v4',
  grid: 'M5 5h5.5v5.5H5zM13.5 5H19v5.5h-5.5zM5 13.5h5.5V19H5zM13.5 13.5H19V19h-5.5z', list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.5V12l3 2', spark: 'M12 4c.6 4.600 3.400 7.400 8 8-4.600.6-7.400 3.400-8 8-.6-4.600-3.400-7.400-8-8 4.600-.6 7.400-3.400 8-8Z',
  bookmark: 'M7 4.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V5.5a1 1 0 0 1 1-1Z', folder: 'M4 7a1.5 1.5 0 0 1 1.5-1.5H9l2 2.5h7.5A1.5 1.5 0 0 1 20 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5Z',
  sync: 'M19.5 9A8 8 0 0 0 5.200 7.5L4 9M4 4.5V9h4.5M4.5 15a8 8 0 0 0 14.300 1.5L20 15M20 19.5V15h-4.5', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l4.5 4.5', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7',
  close: 'M6 6l12 12M18 6 6 18', more: 'M6 12h.01M12 12h.01M18 12h.01', star: 'M12 4.5l2.300 4.800 5.200.7-3.800 3.600.9 5.200-4.600-2.5-4.600 2.5.9-5.200L4.5 10l5.200-.7Z', check: 'M5 12.5l4.5 4.5L19 7.5',
  download: 'M12 4.5v10.5M7.5 11 12 15.5 16.5 11M5 19.5h14', update: 'M18.5 12a6.5 6.5 0 1 1-2-4.700M17 4v3.5h-3.5', globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM3.5 12h17M12 3.5c2.5 2.5 3.5 5.300 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.300-3.5-8.5s1-6 3.5-8.5Z',
  chart: 'M5 19.5V13M10 19.5V5M15 19.5V9.5M20 19.5V15', key: 'M8.5 15.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12.5 11.5H21M18 11.5v3.5M15 11.5V14', cap: 'M12 5 2.5 9.5 12 14l9.5-4.5ZM6.5 11.800V16c0 1.200 2.5 2.5 5.5 2.5s5.5-1.300 5.5-2.5v-4.200M21.5 9.5V15',
  settings: 'M5 7h8M17 7h2M5 12h2M11 12h8M5 17h6M15 17h4M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM13 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', exit: 'M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4M14.5 8l4 4-4 4M18.5 12H10', pin: 'M12 21s6.5-5.700 6.5-11a6.5 6.5 0 1 0-13 0c0 5.300 6.5 11 6.5 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  users: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 19.5c0-3 2.5-5 6.5-5s6.5 2 6.5 5M16 5a3.5 3.5 0 0 1 0 6.5M17.5 14.700c2.5.5 4 2.300 4 4.800', warn: 'M12 4 2.800 19.5h18.400ZM12 10v4.5M12 17h.01', plus: 'M12 5v14M5 12h14', stop: 'M7 7h10v10H7z', wifi: 'M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10 16.5a3 3 0 0 1 4 0M12 19.5h.01M4 4l16 16',
  school: 'M4 20V9l8-4.5L20 9v11M9.5 20v-5h5v5M8 11.5h.01M12 11.5h.01M16 11.5h.01M3 20h18', edit: 'M5 19l1-4L16 5l3 3L9 18ZM14 7l3 3', reply: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6', info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 11v5M12 8h.01',
  pdf: 'M7 3.5h7l4.5 4.5V19.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1ZM13.5 3.5V8.5h5M9 13h6M9 16.5h4', doc: 'M7 3.5h7l4.5 4.5V19.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1ZM13.5 3.5V8.5h5', slides: 'M4 5h16v11H4zM12 16v4M8.5 20h7', sheet: 'M5 5h14v14H5zM5 10h14M5 14.5h14M10.5 5v14', zip: 'M6 4.5h12v15H6zM12 4.5v2M12 8.5v2M12 12.5v3', film: 'M4.5 6h15v12h-15zM10 9.5v5l4-2.5Z', sound: 'M5 10v4M9 7v10M13 9v6M17 5.5v13M20.5 10v4', image: 'M4.5 5h15v14h-15zM5 16l4.5-4.5 4 4 2-2 4 4M15 9.5h.01',
  code: 'M9 8l-4.5 4L9 16M15 8l4.5 4L15 16', link: 'M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1', assign: 'M4.5 13v5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-5M12 15V4.5M8 8.5l4-4 4 4', quiz: 'M5 6.5l1.5 1.5L9 5M5 13l1.5 1.5L9 11.5M12.5 7H19M12.5 13H19M5 19h14', forum: 'M4 5.5h11v8H8.5L5.5 16v-2.5H4ZM18 9h2v8h-1.5v2.5L15.5 17H10v-1',
  book: 'M12 6.5C10 5 7.5 4.5 4 4.5v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-13c-3.5 0-6 .5-8 2ZM12 6.5v13', play: 'M8 5.5v13l10.5-6.5Z', puzzle: 'M5 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H5Z', video: 'M4 7h11v10H4zM15 11l5-3v8l-5-3Z',
};

export function icon(name, className = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', `i ${className}`);
  p.setAttribute('d', D[name] ?? D.doc);
  s.append(p);
  return s;
}

const EXT = { pdf: ['pdf', 'red'], ppt: ['slides', 'orange'], pptx: ['slides', 'orange'], odp: ['slides', 'orange'], doc: ['doc', 'blue'], docx: ['doc', 'blue'], odt: ['doc', 'blue'], xls: ['sheet', 'green'], xlsx: ['sheet', 'green'], csv: ['sheet', 'green'], ods: ['sheet', 'green'],
  zip: ['zip', 'brown'], rar: ['zip', 'brown'], '7z': ['zip', 'brown'], mp4: ['film', 'purple'], mov: ['film', 'purple'], avi: ['film', 'purple'], mkv: ['film', 'purple'], mp3: ['sound', 'purple'], m4a: ['sound', 'purple'], wav: ['sound', 'purple'], png: ['image', 'teal'], jpg: ['image', 'teal'], jpeg: ['image', 'teal'], gif: ['image', 'teal'],
  py: ['code', 'indigo'], java: ['code', 'indigo'], c: ['code', 'indigo'], js: ['code', 'indigo'], sql: ['code', 'indigo'], html: ['code', 'indigo'], ipynb: ['code', 'indigo'], r: ['code', 'indigo'] };
const MOD = { folder: ['folder', 'teal'], url: ['link', 'indigo'], assign: ['assign', 'orange'], quiz: ['quiz', 'pink'], forum: ['forum', 'green'], page: ['book', 'cyan'], book: ['book', 'cyan'], lesson: ['cap', 'purple'], choice: ['chart', 'mint'], feedback: ['chart', 'mint'], questionnaire: ['chart', 'mint'], survey: ['chart', 'mint'],
  h5pactivity: ['play', 'red'], hvp: ['play', 'red'], lti: ['puzzle', 'brown'], bigbluebuttonbn: ['video', 'blue'], zoom: ['video', 'blue'], teams: ['video', 'blue'], glossary: ['book', 'orange'], wiki: ['book', 'orange'], workshop: ['users', 'purple'] };

/** [icon, colour] of an element of a course. */
export const moduleStyle = (m, ext) => (['resource', 'pdfannotator'].includes(m.modname) ? EXT[ext] ?? ['doc', 'blue'] : MOD[m.modname] ?? ['grid', 'gray']);
