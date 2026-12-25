import { h, button, spinner } from './dom.js';
import { icon, moduleStyle } from './icons.js';
import { app, call, panel, closePanel, act, go, openModule, openFile, setPrefs, render, toast, isFile, colors } from './app.js';
import { decode, fold, extension } from '../commun/text.js';

/** One box to find a course, an element or a file (Ctrl + K). */
export function search() {
  const index = [];
  for (const c of app.state.courses.filter((x) => !x.hidden)) {
    index.push({ key: fold(`${c.title} ${c.code}`), title: c.title, detail: [c.code, c.year].filter(Boolean).join(' · '), c, rank: c.status === 'current' ? 0 : 1, run: () => go({ page: 'course', id: c.id }) });
    for (const s of app.contents.get(c.id) ?? []) for (const m of s.modules) {
      if (!m.visible || ['label', 'subsection'].includes(m.modname)) continue;
      const name = decode(m.name), rank = c.status === 'current' ? 2 : 3;
      index.push({ key: fold(`${name} ${isFile(m) ? m.files[0].filename : ''} ${c.title} ${c.code}`), title: name, detail: c.title, m, rank, run: () => { if (!isFile(m)) go({ page: 'course', id: c.id }); openModule(m, c.id); } });
      if (m.modname === 'folder') m.files.forEach((f, i) => index.push({ key: fold(`${f.filename} ${name} ${c.title} ${c.code}`), title: f.filename, detail: `${name} · ${c.title}`, m: { modname: 'resource', files: [f] }, rank, run: () => openFile(m, i) }));
    }
  }
  index.sort((a, b) => a.rank - b.rank);
  let at = 0, hits = [];
  const list = h('div.results'), input = h('input', { type: 'text', placeholder: 'Cours, document, devoir…', spellcheck: false, 'aria-label': 'Chercher' });
  const run = (x) => { closePanel(); x?.run(); };
  const draw = () => {
    const words = fold(input.value).split(/\s+/).filter(Boolean);
    hits = (words.length ? index.filter((x) => words.every((w) => x.key.includes(w))) : index.filter((x) => x.rank === 0)).slice(0, 40); at = Math.min(at, Math.max(0, hits.length - 1));
    list.replaceChildren(...(hits.length ? hits.map((x, i) => { const st = x.m && moduleStyle(x.m, extension(x.m.files?.[0]?.filename)); return h('button.line', { class: i === at && 'on', onclick: () => run(x), onpointermove: () => { if (at !== i) { list.children[at]?.classList.remove('on'); at = i; list.children[i].classList.add('on'); } } }, x.c ? h('span.tag', { vars: colors(x.c) }, x.c.initials) : h('span.ic', { class: `t-${st[1]}` }, icon(st[0])), h('span.grow', h('div.clip', x.title), h('div.small.muted.clip', x.detail))); }) : [h('div.empty', 'Rien trouvé.')]));
  };
  input.addEventListener('input', () => { at = 0; draw(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % (hits.length || 1); draw(); list.children[at]?.scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter') run(hits[at]); });
  draw();
  panel(h('div.pan', h('label.field', icon('search'), input), list));
}

/** Which groups the public timetable is read for. */
export function groupsPanel() {
  const chosen = new Set(app.state.groups), chips = h('div.chips'), list = h('div.results'), input = h('input', { type: 'text', placeholder: 'Ton groupe, par exemple 1BIN ou 1APS G3', spellcheck: false, 'aria-label': 'Chercher un groupe' });
  let timer, turn = 0, found = null, note = 'Écris les premières lettres de ton groupe.';
  const flip = (id) => { if (!chosen.delete(id)) { if (chosen.size >= 12) return toast('12 groupes au maximum.'); chosen.add(id); } draw(); };
  const draw = () => {
    chips.replaceChildren(...[...chosen].map((g) => h('button.chip.on', { onclick: () => flip(g), title: 'Retirer' }, g, icon('close'))));
    list.replaceChildren(...(found?.length ? found.map((g) => h('button.line', { class: chosen.has(g.id) && 'on', 'aria-pressed': chosen.has(g.id) ? 'true' : 'false', onclick: () => flip(g.id) }, h('span.grow', h('div.strong', g.id), h('div.small.muted', g.department)), icon(chosen.has(g.id) ? 'check' : 'plus', 'muted'))) : [found === undefined ? spinner('Recherche…') : h('div.empty', note)]));
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const text = input.value.trim(), mine = ++turn;
    if (!text) { found = null; note = 'Écris les premières lettres de ton groupe.'; draw(); return; }
    timer = setTimeout(async () => {
      if (!found) { found = undefined; draw(); }
      let r = [], problem = 'Aucun groupe trouvé. Le nom est celui de ton horaire en ligne.';
      try { r = await call('searchGroups', text); } catch (e) { problem = e.message; }
      if (mine === turn) { found = r; note = problem; draw(); }
    }, 300);
  });
  draw();
  panel(h('div.pan', h('div', h('h1', 'Ton horaire'), h('p.muted', `Choisis ton groupe précis, par exemple 1BIN2 plutôt que 1BIN. Studia lit l'horaire public de ${app.school.short} et le met à jour toute seule.`)), chips, h('label.field', icon('search'), input), list,
    h('div.foot', button('btn', null, 'Plus tard', closePanel), button('btn.primary', null, 'Enregistrer', async () => { closePanel(); await act(() => call('setGroups', [...chosen])); }))));
}

export function settings() {
  const themes = { iris: ['Iris', '#5841CE', '#907BFF'], ocean: ['Océan', '#0866BA', '#16B7C7'], foret: ['Forêt', '#007654', '#54B878'], framboise: ['Framboise', '#B52562', '#F47D8B'], ambre: ['Ambre', '#AC4A0C', '#F2AA34'], graphite: ['Graphite', '#40516B', '#8397B4'] };
  const box = h('div.pan');
  const set = async (x) => { await setPrefs(x); render(); draw(); };
  const draw = () => box.replaceChildren(h('h1', 'Réglages'),
    h('section', h('h3', 'Couleur'), h('div.themes', Object.entries(themes).map(([k, [name, a, b]]) => h('button.theme', { class: app.prefs.palette === k && 'on', 'aria-pressed': app.prefs.palette === k ? 'true' : 'false', vars: { '--a': a, '--b': b }, onclick: () => set({ palette: k }) }, h('i'), name)))),
    h('section', h('h3', 'Mode'), h('div.seg', [['system', 'Comme Windows'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, t]) => h('button', { class: app.prefs.mode === k && 'on', onclick: () => set({ mode: k }) }, t)))),
    h('section', h('h3', 'École'), h('dl.facts', h('dt', 'École'), h('dd', app.school.name), h('dt', 'Compte'), h('dd', app.state.site?.fullname ?? 'Pas connecté'), h('dt', 'Groupes'), h('dd', app.state.groups.join(', ') || 'Aucun', ' ', button('linkish', null, 'Changer', groupsPanel)), h('dt', 'Version'), h('dd', `Studia_beta1 ${app.version}`))),
    h('p.small.muted', "Tes cours, ton horaire et ton accès restent sur ce PC. Studia_beta1 n'est pas une app officielle de l'école."),
    h('div.foot', button('btn.primary', null, 'Terminé', closePanel)));
  draw(); panel(box);
}
