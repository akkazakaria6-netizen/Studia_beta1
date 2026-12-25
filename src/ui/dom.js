import { icon } from './icons.js';

/** h('button.primary', { onclick }, 'Texte', child…). Text is always text: nothing here reads HTML. */
export function h(spec, props, ...children) {
  if (props instanceof Node || typeof props !== 'object' || props === null || Array.isArray(props)) { children.unshift(props); props = {}; }
  const [tag, ...classes] = spec.split('.'), e = document.createElement(tag || 'div');
  if (classes.length) e.className = classes.join(' ');
  if (tag === 'button') e.type = 'button';
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className += ` ${v}`;
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) e.style.setProperty(n, x);
    else if (k === 'data') Object.assign(e.dataset, v);
    else if (k in e && k !== 'list' && k !== 'role') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, children);
  return e;
}
function add(e, children) { for (const c of children.flat(Infinity)) if (c !== undefined && c !== null && c !== false && c !== '') e.append(c instanceof Node ? c : String(c)); }

export const button = (cls, ic, label, onclick, more = {}) => h(`button.${cls}`, { onclick, title: more.title ?? (cls.includes('round') ? label : undefined), 'aria-label': cls.includes('round') ? label : undefined, ...more }, ic && icon(ic), !cls.includes('round') && h('span', label));
export const empty = (art, title, text, action) => h('div.empty', art && h('img', { src: art, alt: '' }), h('h3', title), text && h('p', text), action);
export const spinner = (text) => h('div.loading', h('span.spin'), text);

// Texts written by teachers

const KEEP = new Set('P BR B STRONG I EM U S SUB SUP UL OL LI H1 H2 H3 H4 H5 H6 BLOCKQUOTE PRE CODE TABLE THEAD TBODY TFOOT TR TD TH CAPTION HR SPAN DIV DL DT DD FIGURE FIGCAPTION SMALL MARK DETAILS SUMMARY'.split(' '));
const DROP = new Set('SCRIPT STYLE NOSCRIPT TEMPLATE FORM INPUT BUTTON SELECT TEXTAREA OBJECT EMBED SVG MATH LINK META BASE HEAD TITLE'.split(' '));

/** Rebuilds a text from Moodle with only harmless elements: no script, no style, no form. Links call onlink(url, text). */
export function rich(html, onlink) {
  const box = h('div.rich');
  const link = (url, label) => h('a', { href: '#', title: url, onclick: (e) => { e.preventDefault(); onlink(url, label); } });
  const copy = (from, to) => {
    for (const n of from.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) { to.append(n.data); continue; }
      if (n.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = n.tagName.toUpperCase();
      if (DROP.has(tag)) continue;
      if (tag === 'A') {
        const url = safe(n.getAttribute('href'));
        if (!url) { copy(n, to); continue; }
        const a = link(url, n.textContent.trim()); copy(n, a); to.append(a);
      } else if (tag === 'IMG') {
        const url = safe(n.getAttribute('src'), true);
        if (!url) continue;
        const i = h('img', { alt: n.getAttribute('alt') ?? '', loading: 'lazy', src: url.includes('pluginfile.php') ? `moodle-img://f/?u=${encodeURIComponent(url)}` : url }), w = parseInt(n.getAttribute('width'), 10);
        if (w > 0) i.width = Math.min(w, 1200);
        i.addEventListener('error', () => i.remove());
        to.append(i);
      } else if (['IFRAME', 'VIDEO', 'AUDIO'].includes(tag)) {
        const url = safe(n.getAttribute('src') ?? n.querySelector('source')?.getAttribute('src'));
        if (url) { const a = link(url, 'Vidéo'); a.className = 'media'; a.append(icon('play'), tag === 'AUDIO' ? "Écouter l'enregistrement" : 'Voir la vidéo'); to.append(a); }
      } else if (KEEP.has(tag)) {
        const e = document.createElement(tag);
        for (const k of ['colspan', 'rowspan']) { const v = parseInt(n.getAttribute(k), 10); if (v > 1 && v < 50) e.setAttribute(k, v); }
        copy(n, e); to.append(e);
      } else copy(n, to);
    }
  };
  copy(new DOMParser().parseFromString(String(html ?? ''), 'text/html').body, box);
  return box;
}

function safe(url, picture = false) {
  const s = (url ?? '').trim();
  if (/^https:\/\//i.test(s) || (!picture && /^(http|mailto|tel|msteams):/i.test(s))) return s;
  if (picture && /^https?:/i.test(s) && s.includes('pluginfile.php')) return s;      // the app itself checks that it comes from the school
  if (picture && /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(s)) return s;
  return null;
}
