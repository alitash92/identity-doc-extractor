// Guard: the React console renders web/run.json, the committed pipeline run.
// `make demo` (stdlib only — no venv, no keys, no GPU) regenerates it. If it
// is missing on a fresh clone, try to produce it, then fail loudly with the
// exact command if that is not possible.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const runJson = resolve(root, 'web', 'run.json');

if (!existsSync(runJson)) {
  // The demo is pure stdlib, so we can generate the run with the system python.
  for (const py of ['python3', 'python']) {
    const r = spawnSync(py, ['scripts/demo.py'], { cwd: root, stdio: 'ignore' });
    if (r.status === 0 && existsSync(runJson)) break;
  }
}

if (!existsSync(runJson)) {
  console.error(
    '\n  web/run.json not found — the console needs the committed pipeline run.\n' +
      '  Generate it once (offline, no keys, no GPU):\n\n' +
      '      make demo\n',
  );
  process.exit(1);
}
