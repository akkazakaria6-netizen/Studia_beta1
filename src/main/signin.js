import { createHash, randomInt } from 'node:crypto';

/** Reads "studia://token=…", the answer of Moodle's sign-in page for apps. Null when it is not one, or was not asked by us. */
export function readToken(location, base, passport) {
  const m = /^[a-z][a-z0-9+.-]*:\/\/token=([A-Za-z0-9+/=_%-]+?)\/?$/i.exec(location ?? '');
  if (!m) return null;
  const [site, token] = Buffer.from(m[1].replace(/%2B/gi, '+').replace(/%2F/gi, '/').replace(/%3D/gi, '='), 'base64').toString('utf8').split(':::');
  if (!/^[a-f0-9]{20,128}$/i.test(token ?? '')) return null;
  return site === createHash('md5').update(base + passport).digest('hex') ? token : null;
}

/**
 * Connects the student on the school's own page, in a window of the app. Studia never sees the password: it only receives
 * the key Moodle gives to its apps. The session stays in the app, which lets it renew that key alone later.
 */
export class SignIn {
  #pending = null;

  constructor({ school, session, BrowserWindow, shell, userAgent }) {
    Object.assign(this, { school, session, BrowserWindow, shell, userAgent });
    session.webRequest.onHeadersReceived({ urls: [`${school.moodle}/admin/tool/mobile/launch.php*`] }, (d, done) => {
      const at = Object.entries(d.responseHeaders ?? {}).find(([k]) => k.toLowerCase() === 'location')?.[1]?.[0], p = this.#pending;
      const token = p && at ? readToken(at, school.moodle, p.passport) : null;
      if (!token) return done({});
      done({ cancel: true });
      p.finish({ token });
    });
  }

  get #launch() {
    const u = new URL(`${this.school.moodle}/admin/tool/mobile/launch.php`);
    u.search = new URLSearchParams({ service: 'moodle_mobile_app', passport: this.#pending.passport, urlscheme: 'studia', ...(this.school.sso ? { oauthsso: this.school.sso } : {}) });
    return u.toString();
  }

  #start({ parent, visible, limit }) {
    this.#pending?.finish({ cancelled: true });
    return new Promise((resolve) => {
      const win = new this.BrowserWindow({
        parent: visible ? parent : undefined, modal: false, show: visible, width: 520, height: 720, minWidth: 420, minHeight: 520, autoHideMenuBar: true,
        title: 'Connexion', backgroundColor: '#ffffff', webPreferences: { session: this.session, sandbox: true, contextIsolation: true, nodeIntegration: false },
      });
      let quiet;
      const finish = (result) => {
        if (this.#pending !== me) return;
        this.#pending = null;
        clearTimeout(timer); clearTimeout(quiet);
        if (!win.isDestroyed()) win.destroy();
        resolve(result);
      };
      const me = this.#pending = { passport: String(randomInt(1e8, 1e9)), finish, win };
      const timer = setTimeout(() => finish({ needsUser: true }), limit);
      const page = win.webContents;
      page.setUserAgent(this.userAgent);
      win.on('closed', () => finish({ cancelled: true }));
      page.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) this.shell.openExternal(url); return { action: 'deny' }; });
      // The title always says which site is asking for the password.
      win.on('page-title-updated', (e) => { e.preventDefault(); });
      page.on('did-navigate', (_, url) => { try { win.setTitle(`Connexion – ${new URL(url).host}`); } catch { /* about:blank */ } });
      page.on('did-fail-load', (_, code, text, url, main) => {
        if (main && code !== -3 && this.#pending === me) finish({ error: "La page de connexion de l'école ne répond pas. Vérifie ta connexion internet." });
      });
      if (!visible) {
        // A page that stays still is waiting for someone: stop there, the student will be asked properly.
        const wait = () => { clearTimeout(quiet); quiet = setTimeout(() => finish({ needsUser: true }), 6000); };
        page.on('did-start-navigation', () => clearTimeout(quiet)); page.on('did-stop-loading', wait);
      }
      page.loadURL(this.#launch).catch(() => { /* reported by did-fail-load */ });
    });
  }

  /** @returns {Promise<{token?: string, cancelled?: true, error?: string, needsUser?: true}>} */
  ask(parent) { return this.#start({ parent, visible: true, limit: 15 * 60000 }); }

  /** Tries with the session already there, without showing anything. */
  silent() { return this.#pending ? Promise.resolve({ needsUser: true }) : this.#start({ visible: false, limit: 30000 }); }

  focus() { this.#pending?.win.focus(); }
  cancel() { this.#pending?.finish({ cancelled: true }); }
}
