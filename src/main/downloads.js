import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import { finished } from 'node:stream/promises';
import { extension } from '../commun/text.js';
import { MoodleError } from './moodle.js';
import { fileKey } from './library.js';

/** Downloads course files and tells how far they are. Emits 'change'. */
export class Downloads extends EventEmitter {
  #running = new Map(); #list = new Map(); #bulk = new Map(); #told = 0; #later = null;

  constructor({ moodle, library, store, fetch }) { super(); Object.assign(this, { moodle, library, store, fetch }); }

  /** Running downloads, then the ones finished less than a second ago. */
  list() { return [...this.#list.entries()].map(([key, d]) => ({ key, ...d })).sort((a, b) => Number(a.done) - Number(b.done)); }
  bulk() { return Object.fromEntries([...this.#bulk].map(([id, b]) => [id, b.progress])); }

  #tell(now = true) {
    clearTimeout(this.#later);
    const wait = now ? 0 : 120 - (Date.now() - this.#told);
    if (wait > 0) { this.#later = setTimeout(() => this.#tell(), wait); return; }
    this.#told = Date.now(); this.emit('change');
  }

  /** @returns {Promise<{file: string, kept: string|null}>} the file on the disk, downloaded only when needed */
  get(file, course, signal) {
    const key = fileKey(file), folder = this.store.folderOf(course);
    if (this.library.state(file, folder) === 'current') return Promise.resolve({ file: this.library.path(file, folder), kept: null });
    if (!this.#running.has(key)) this.#running.set(key, this.#download(file, folder, key, signal).finally(() => this.#running.delete(key)));
    return this.#running.get(key);
  }

  async #open(file, signal) {
    const ask = async (token) => {
      const signals = [AbortSignal.timeout(20 * 60000), signal].filter(Boolean);
      try { return await this.fetch(this.moodle.fileURL(file.fileurl, token), { signal: AbortSignal.any(signals) }); } catch (e) {
        if (signal?.aborted) throw e;
        throw new MoodleError('offline', 'Téléchargement impossible : pas de connexion.');
      }
    };
    const refused = async (r) => (r.headers.get('content-type') ?? '').includes('json') && extension(file.filename) !== 'json' ? ((await r.json().catch(() => ({}))).errorcode ?? 'error') : null;
    const token = this.moodle.token();
    let r = await ask(token), code = await refused(r);
    if (code === 'invalidtoken') {
      const fresh = await this.moodle.renew(token);
      if (!fresh) throw new MoodleError('token', 'Ton école demande de te reconnecter.');
      r = await ask(fresh); code = await refused(r);
    }
    if (code || !r.ok || !r.body) throw new MoodleError('server', `Ton école a refusé ce fichier (${code ?? r.status}).`);
    return r;
  }

  async #download(file, folder, key, signal) {
    const dest = this.library.reserve(file, folder), tmp = path.join(path.dirname(dest), `.${randomUUID()}.part`), item = { name: file.filename, progress: null, done: false };
    this.#list.set(key, item); this.#tell();
    try {
      const r = await this.#open(file, signal);
      const total = Number(r.headers.get('content-length')) || file.filesize || 0;
      fs.mkdirSync(path.dirname(tmp), { recursive: true });
      const out = fs.createWriteStream(tmp);
      out.on('error', () => { /* reported by the loop below */ });
      let got = 0;
      try {
        for await (const chunk of r.body) {
          if (!out.write(chunk)) await once(out, 'drain');
          got += chunk.length;
          if (total) item.progress = Math.min(0.99, got / total);
          this.#tell(false);
        }
        out.end(); await finished(out);
      } catch (e) {
        out.destroy();
        if (signal?.aborted) throw e;
        throw e.code === 'ENOSPC' ? new Error("Il n'y a plus de place sur ton PC.") : new MoodleError('offline', 'Le téléchargement a été coupé. Réessaie.');
      }
      if (process.platform === 'win32') try { fs.writeFileSync(`${tmp}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n'); } catch { /* not an NTFS disk */ }
      let kept;
      try { kept = this.library.install(tmp, file, dest); } catch (e) {
        throw ['EPERM', 'EBUSY', 'EACCES'].includes(e.code) ? new Error(`« ${path.basename(dest)} » est ouvert dans une autre app : ferme-le, puis réessaie.`) : e;
      }
      Object.assign(item, { progress: 1, done: true });
      setTimeout(() => { if (this.#list.get(key) === item) { this.#list.delete(key); this.#tell(); } }, 1000);
      this.#tell();
      return { file: dest, kept };
    } catch (e) { fs.rmSync(tmp, { force: true }); this.#list.delete(key); this.#tell(); throw e; }
  }

  /** Every file of a course, three at a time. */
  async all(course) {
    if (this.#bulk.has(course)) return null;
    const folder = this.store.folderOf(course), files = (this.store.contents(course) ?? []).flatMap((s) => s.modules).filter((m) => m.visible).flatMap((m) => m.files)
      .filter((f) => this.moodle.owns(f.fileurl ?? '') && this.library.state(f, folder) !== 'current');
    if (!files.length) return { done: 0, failed: 0, total: 0 };
    const stop = new AbortController(), state = { progress: 0, stop }, queue = [...files];
    let done = 0, failed = 0;
    this.#bulk.set(course, state); this.#tell();
    await Promise.all([0, 1, 2].map(async () => {
      while (queue.length && !stop.signal.aborted) {
        try { await this.get(queue.shift(), course, stop.signal); done++; } catch { if (!stop.signal.aborted) failed++; }
        state.progress = (done + failed) / files.length; this.#tell();
      }
    }));
    this.#bulk.delete(course); this.#tell();
    return { done, failed, total: files.length, stopped: stop.signal.aborted };
  }
  stopAll(course) { this.#bulk.get(course)?.stop.abort(); }
  forget() { for (const b of this.#bulk.values()) b.stop.abort(); }
}
