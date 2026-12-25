import fs from 'node:fs';
import path from 'node:path';
import { fileName, extension } from '../commun/text.js';

/** Identity of a file on Moodle, whatever the variant of its address (token, forced download…). */
export const fileKey = (f) => (f.fileurl ? f.fileurl.split('?')[0].replace('/webservice/pluginfile.php', '/pluginfile.php') : f.filename);

/**
 * Remembers which file on the disk belongs to which Moodle document. Several documents can share a name: each gets its own file.
 * A copy the student has annotated is never overwritten.
 */
export class Library {
  #records = {}; #owners = new Map(); #index;

  constructor({ index, root }) {
    this.#index = index; this.root = root;
    try { this.#records = JSON.parse(fs.readFileSync(index, 'utf8')); } catch { /* first launch */ }
    for (const [k, r] of Object.entries(this.#records)) this.#owners.set(r.path.toLowerCase(), k);
  }

  #save() {
    fs.mkdirSync(path.dirname(this.#index), { recursive: true });
    fs.writeFileSync(`${this.#index}.tmp`, JSON.stringify(this.#records)); fs.renameSync(`${this.#index}.tmp`, this.#index);
  }

  #stat(rel) { try { const s = fs.statSync(path.join(this.root, rel)); return s.isFile() ? s : null; } catch { return null; } }

  static #numbered(rel, n) {
    if (n < 2) return rel;
    const e = extension(rel);
    return e ? `${rel.slice(0, -e.length - 1)} (${n}).${e}` : `${rel} (${n})`;
  }

  #locate(file, folder) {
    const key = fileKey(file);
    if (this.#records[key]) return this.#records[key].path;
    const dirs = (file.filepath ?? '/').split('/').filter(Boolean).map((d) => fileName(d, 45));
    const base = [fileName(folder, 55), ...dirs, fileName(file.filename)].join('/');
    for (let n = 1; ; n++) {
      const rel = Library.#numbered(base, n), owner = this.#owners.get(rel.toLowerCase());      // Windows ignores capitals in names
      if (owner && owner !== key) continue;
      const s = this.#stat(rel);
      if (!s || s.size === file.filesize) return rel;
    }
  }

  path(file, folder) { return path.join(this.root, this.#locate(file, folder)); }

  /** 'missing', 'current', or 'outdated' when the teacher published a newer version. */
  state(file, folder) {
    const rel = this.#locate(file, folder), s = this.#stat(rel);
    if (!s) return 'missing';
    const have = this.#records[fileKey(file)]?.stamp ?? s.mtimeMs / 1000;
    return have >= (file.timemodified ?? 0) ? 'current' : 'outdated';
  }

  /** Two files with the same name never race for one place. */
  reserve(file, folder) {
    const rel = this.#locate(file, folder);
    this.#owners.set(rel.toLowerCase(), fileKey(file));
    return path.join(this.root, rel);
  }

  /** Puts a downloaded file in place. Returns the name of the student's own copy when one had to be kept. */
  install(tmp, file, dest) {
    const key = fileKey(file), rel = path.relative(this.root, dest).split(path.sep).join('/'), old = this.#stat(rel), known = this.#records[key];
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    let kept = null;
    if (old && (!known || old.size !== known.size || old.mtimeMs - known.date > 5000)) {
      const e = extension(rel), stem = e ? rel.slice(0, -e.length - 1) : rel, base = `${stem} – ma version ${new Date().toISOString().slice(0, 10)}${e ? `.${e}` : ''}`;
      let n = 1;
      while (this.#stat(Library.#numbered(base, n))) n++;
      const copy = Library.#numbered(base, n);
      fs.renameSync(dest, path.join(this.root, copy));
      kept = path.basename(copy);
    }
    fs.renameSync(tmp, dest);
    const s = fs.statSync(dest);
    this.#records[key] = { path: rel, size: s.size, date: s.mtimeMs, stamp: file.timemodified ?? 0 };
    this.#owners.set(rel.toLowerCase(), key);
    this.#save();
    return kept;
  }
}
