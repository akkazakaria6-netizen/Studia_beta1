import path from 'node:path';

const AWAY = /^(mailto|msteams|zoommtg|zoomus|webex|tel):/i;

/** The school's pages, inside the window: tests, handing in an assignment, writing on a forum. */
export class WebPane {
  #view = null; #wanted = null; #lastSignIn = 0;

  constructor({ window, WebContentsView, session, moodle, shell, userAgent, downloads, tell }) {
    Object.assign(this, { window, WebContentsView, session, moodle, shell, userAgent, tell });
    session.on('will-download', (_, item) => {
      const file = downloads(item.getFilename());
      item.setSavePath(file);
      item.once('done', (_e, state) => tell('toast', state === 'completed' ? { text: `« ${path.basename(file)} » est dans tes téléchargements.`, file } : { text: 'Le téléchargement a échoué.' }));
    });
    session.setPermissionRequestHandler((_, permission, done, d) => done(permission === 'fullscreen' || permission === 'clipboard-sanitized-write' || (permission === 'openExternal' && AWAY.test(d.externalURL ?? ''))));
    session.setPermissionCheckHandler((_, permission) => permission === 'fullscreen' || permission === 'clipboard-sanitized-write');
  }

  #make() {
    const v = new this.WebContentsView({ webPreferences: { session: this.session, sandbox: true, contextIsolation: true, nodeIntegration: false } }), page = v.webContents;
    page.setUserAgent(this.userAgent);
    v.setBackgroundColor('#ffffff');
    page.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) this.go(url); else if (AWAY.test(url)) this.shell.openExternal(url); return { action: 'deny' }; });
    page.on('will-navigate', (e) => { if (AWAY.test(e.url)) { e.preventDefault(); this.shell.openExternal(e.url); } else if (!/^https?:/.test(e.url)) e.preventDefault(); else if (this.moodle.owns(e.url) && !this.#isSignIn(e.url)) this.#wanted = e.url; });
    for (const name of ['did-start-loading', 'did-stop-loading', 'page-title-updated', 'did-navigate', 'did-navigate-in-page']) page.on(name, () => this.#report());
    page.on('did-fail-load', (_, code, text, url, main) => { if (main && code !== -3) this.#report("Cette page ne s'ouvre pas. Vérifie ta connexion internet."); });
    page.on('did-finish-load', () => this.#connect());
    this.window.contentView.addChildView(v);
    return v;
  }

  #isSignIn(url) { try { return /^\/(login|auth)\//.test(new URL(url).pathname); } catch { return false; } }
  #report(error = null) {
    const p = this.#view?.webContents;
    if (p) this.tell('web', { title: p.getTitle(), url: p.getURL(), loading: p.isLoading(), back: p.navigationHistory.canGoBack(), forward: p.navigationHistory.canGoForward(), error });
  }

  /** On Moodle's sign-in page: presses "Se connecter avec son compte" itself, then goes back to the page that was asked for. */
  async #connect() {
    const page = this.#view?.webContents, url = page?.getURL() ?? '';
    if (!this.moodle.owns(url)) return;
    if (this.#isSignIn(url)) {
      if (Date.now() - this.#lastSignIn < 30000) return;
      const link = await page.executeJavaScript(`document.querySelector('a[href*="/auth/oauth2/login.php"], a[href*="/auth/oidc"], a[href*="/auth/saml2/login.php"]')?.href ?? null`).catch(() => null);
      if (link && this.moodle.owns(link) && page.getURL() === url) { this.#lastSignIn = Date.now(); page.loadURL(link).catch(() => {}); }
    } else if (this.#lastSignIn && this.#wanted) {
      const target = this.#wanted;
      this.#lastSignIn = 0;
      if (url.split('#')[0] !== target.split('#')[0]) page.loadURL(target).catch(() => {});       // Moodle sometimes lands on its home page instead
    }
  }

  go(url) {
    if (!/^https?:\/\//.test(url)) return;
    this.#view ??= this.#make();
    this.#wanted = this.moodle.owns(url) ? url : null; this.#lastSignIn = 0;
    this.#view.webContents.loadURL(url).catch(() => { /* reported by did-fail-load */ });
  }
  place(b) {
    if (!this.#view) return;
    this.#view.setVisible(!!b);
    if (b) this.#view.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.max(0, Math.round(b.width)), height: Math.max(0, Math.round(b.height)) });
  }
  close() {
    if (!this.#view) return;
    this.window.contentView.removeChildView(this.#view); this.#view.webContents.close(); this.#view = null; this.#wanted = null; this.#lastSignIn = 0;
  }
  command(name) {
    const p = this.#view?.webContents;
    if (name === 'back') p?.navigationHistory.goBack(); if (name === 'forward') p?.navigationHistory.goForward(); if (name === 'reload') p?.reload();
    if (name === 'browser' && /^https?:/.test(p?.getURL() ?? '')) this.shell.openExternal(p.getURL());
  }
}
