import { parseCalendar } from '../commun/celcat.js';
import { addDays, isoDay } from '../commun/dates.js';

/** The public side of a CELCAT timetable: groups and their lessons, without an account. */
export class Celcat {
  constructor({ url, fetch }) { this.url = url; this.fetch = fetch; }

  async #get(path, options = {}) {
    let r;
    try { r = await this.fetch(this.url + path, { ...options, headers: { 'X-Requested-With': 'XMLHttpRequest', ...options.headers }, signal: AbortSignal.timeout(30000) }); } catch { throw new Error("L'horaire de l'école ne répond pas."); }
    if (!r.ok) throw new Error(`L'horaire de l'école a refusé la demande (${r.status}).`);
    try { return JSON.parse(await r.text()); } catch { throw new Error("L'horaire de l'école est indisponible pour le moment."); }
  }

  /** @returns {Promise<{id: string, department: string}[]>} */
  async searchGroups(text) {
    const q = new URLSearchParams({ searchTerm: text.trim(), myResources: 'false', pageSize: '40', pageNumber: '1', resType: '103' });
    const d = await this.#get(`/Home/ReadResourceListItems?${q}`);
    return (d.results ?? []).map((g) => ({ id: String(g.id), department: g.dept ?? '' }));
  }

  /** Everything from two weeks ago to seven months ahead, in one request. */
  async lessons(groups, now = new Date()) {
    if (!groups.length) return [];
    const body = new URLSearchParams({ start: isoDay(addDays(now, -14)), end: isoDay(addDays(now, 215)), resType: '103', calView: 'month', colourScheme: '3' });
    for (const g of groups) body.append('federationIds[]', g);
    const d = await this.#get('/Home/GetCalendarData', { method: 'POST', body: body.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    return parseCalendar(d, groups);
  }
}
