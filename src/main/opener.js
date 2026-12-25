import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { extension } from '../commun/text.js';

const CODE = new Set(['py', 'java', 'c', 'h', 'cpp', 'hpp', 'cs', 'js', 'ts', 'jsx', 'tsx', 'json', 'sql', 'r', 'm', 'php', 'css', 'scss', 'xml', 'yml', 'yaml', 'md', 'tex', 'sh', 'kt', 'go', 'rs', 'ipynb', 'csproj', 'gradle', 'properties', 'ini', 'log', 'txt']);
/** Windows would run these instead of showing them. */
const RUNS = new Set(['exe', 'msi', 'msix', 'appx', 'bat', 'cmd', 'com', 'scr', 'pif', 'ps1', 'psm1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'hta', 'cpl', 'reg', 'lnk', 'url', 'jar', 'msc', 'chm', 'gadget', 'application', 'iso', 'img', 'vhd', 'vhdx', 'scf', 'inf', 'dll', 'sh', 'command', 'app', 'dmg', 'pkg']);

export function kindOf(name) {
  const e = extension(name);
  return CODE.has(e) ? 'code' : RUNS.has(e) ? 'runs' : 'document';
}

/** The code editor of this PC, most specific first; Notepad is always there. */
export function findEditor(env = process.env, exists = fs.existsSync, list = (d) => { try { return fs.readdirSync(d); } catch { return []; } }) {
  const local = env.LOCALAPPDATA ?? '', files = env.ProgramFiles ?? '', join = path.win32.join, found = [];
  for (const [dir, match] of [[join(files, 'JetBrains'), /^PyCharm/i], [join(local, 'Programs'), /^PyCharm/i]]) {
    for (const d of list(dir).filter((n) => match.test(n)).sort().reverse()) found.push(join(dir, d, 'bin', 'pycharm64.exe'));
  }
  const code = [join(local, 'Programs', 'Microsoft VS Code', 'Code.exe'), join(files, 'Microsoft VS Code', 'Code.exe')];
  return { python: found.find((p) => exists(p)) ?? null, any: code.find((p) => exists(p)) ?? null, last: join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'notepad.exe') };
}

/** Opens a downloaded file the way a student expects. Returns a sentence to show, or null. */
export async function openFile(file, shell) {
  const kind = kindOf(file);
  if (kind === 'runs') { shell.showItemInFolder(file); return "Par prudence, Studia n'ouvre pas les programmes : le voici dans son dossier."; }
  if (kind === 'code' && process.platform === 'win32') {
    const e = findEditor(), exe = (['py', 'ipynb'].includes(extension(file)) && e.python) || e.any || e.python || e.last;
    const ok = await new Promise((done) => {
      const p = spawn(exe, [file], { detached: true, stdio: 'ignore' });
      p.once('spawn', () => { p.unref(); done(true); }); p.once('error', () => done(false));
    });
    if (ok) return null;
    shell.showItemInFolder(file);      // never the default action here: Windows runs .js and .py files
    return "Je n'ai pas trouvé d'éditeur de code : le fichier est dans son dossier.";
  }
  const problem = await shell.openPath(file);
  if (!problem) return null;
  shell.showItemInFolder(file);
  return "Aucune app de ton PC n'ouvre ce type de fichier : le voici dans son dossier.";
}
