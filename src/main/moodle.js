import { plain } from '../commun/text.js';

export class MoodleError extends Error {
  /** @param {'token'|'denied'|'offline'|'unavailable'|'server'} kind */
  constructor(kind, message) { super(message); this.kind = kind; }
}

const OFFLINE = "Pas de connexion à internet, ou l'école ne répond pas.";

/** Moodle's official web services: the ones its own mobile app uses. */
export class Moodle {
  /**
   * @param {{base: string, fetch: typeof fetch, token: () => string|null, renew: (dead: string|null) => Promise<string|null>}} o
   * renew: gets a new token without bothering the student when this one is refused.
   */
  constructor({ base, fetch, token, renew }) { Object.assign(this, { base, fetch, token, renew }); }

  async call(name, params = {}) {
    const token = this.token();
    try {
      if (!token) throw new MoodleError('token', 'Il faut te connecter.');
      return await this.#send(name, params, token);
    } catch (e) {
      if (e.kind !== 'token') throw e;
      const fresh = await this.renew(token);
      if (!fresh) throw e;
      return this.#send(name, params, fresh);
    }
  }

  async #send(name, params, token) {
    const body = new URLSearchParams({ wstoken: token, wsfunction: name, moodlewsrestformat: 'json' });
    for (const [k, v] of Object.entries(params)) body.set(k, String(v));
    let r, text;
    try {
      r = await this.fetch(`${this.base}/webservice/rest/server.php`, {
        method: 'POST', body: body.toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(30000),
      });
      text = await r.text();
    } catch { throw new MoodleError('offline', OFFLINE); }
    let data;
    try { data = JSON.parse(text); } catch {
      // A page instead of an answer: maintenance, or a Wi-Fi sign-in page.
      throw new MoodleError('unavailable', 'La plateforme de ton école est indisponible pour le moment (maintenance ?).');
    }
    if (data && !Array.isArray(data) && (data.exception || data.errorcode)) {
      if (data.errorcode === 'invalidtoken') throw new MoodleError('token', 'Ton école demande de te reconnecter.');
      if (data.errorcode === 'accessexception') throw new MoodleError('denied', "Ton école ne donne pas accès à cette information depuis l'app.");
      throw new MoodleError('server', plain(data.message ?? data.error) || 'Erreur de la plateforme.');
    }
    return data;
  }

  /** True only for the school's own Moodle: the token never goes anywhere else. */
  owns(url) { try { return new URL(url).origin === new URL(this.base).origin; } catch { return false; } }

  /** Address of a file with its token, or the address unchanged for another site. */
  fileURL(url, token = this.token()) {
    if (!this.owns(url)) return url;
    const u = new URL(url);
    if (!u.pathname.includes('/webservice/pluginfile.php')) u.pathname = u.pathname.replace('/pluginfile.php', '/webservice/pluginfile.php');
    if (!u.pathname.includes('/webservice/pluginfile.php')) return url;
    u.searchParams.delete('token');
    u.searchParams.set('token', token ?? '');
    return u.toString();
  }
}
