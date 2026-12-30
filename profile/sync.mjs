import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');

function run(cmd, args, { env = process.env, allowFail = false } = {}) {
  try {
    return execFileSync(cmd, args, {
      cwd: ROOT,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (err) {
    if (allowFail) return '';
    const detail = (err.stderr || err.stdout || err.message || '').trim();
    throw new Error(`${cmd} ${args.join(' ')} failed: ${detail}`);
  }
}

function parseArgs(argv) {
  const out = { about: '', noPush: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--about' && argv[i + 1]) {
      out.about = argv[++i].trim();
    } else if (argv[i] === '--no-push') {
      out.noPush = true;
    }
  }
  return out;
}

async function updateAboutIfRequested(aboutMsg) {
  if (!aboutMsg) return;
  const cfg = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const list = Array.isArray(cfg.about) ? cfg.about : [];
  if (list[0]?.message === aboutMsg) return;

  const prev = list.map((item, idx) => {
    const copy = { ...item };
    delete copy.head;
    if (idx === 0 && copy.date === 'today') copy.date = 'recently';
    return copy;
  });
  // Keep 5 entries total, preserving the oldest init commit at the bottom
  const tail = prev.length >= 5 ? [...prev.slice(0, 3), prev[prev.length - 1]] : prev;
  cfg.about = [{ message: aboutMsg, date: 'today', head: true }, ...tail];
  await fs.writeFile(CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
}

function resolveToken() {
  if (process.env.GITHUB_TOKEN?.trim()) return process.env.GITHUB_TOKEN.trim();
  const tok = run('gh', ['auth', 'token'], { allowFail: true });
  return tok.trim();
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  // Pull remote updates cleanly (ignore if offline or dirty untracked workflow)
  run('git', ['pull', '--rebase', '--autostash', 'origin', 'main'], { allowFail: true });

  await updateAboutIfRequested(args.about);

  const token = resolveToken();
  if (!token) {
    throw new Error('No GITHUB_TOKEN env var and `gh auth token` returned empty.');
  }

  const env = { ...process.env, GITHUB_TOKEN: token };
  console.log(run(process.execPath, ['profile/fetch.mjs'], { env }));
  console.log(run(process.execPath, ['profile/render.mjs'], { env }));

  // Stage ONLY profile cards, README, config, and sync scripts (never .github/workflows without workflow scope)
  run('git', ['add', 'README.md', 'profile/cards', 'profile/config.json', 'profile/sync.mjs', 'package.json']);

  const diff = run('git', ['diff', '--cached', '--name-only'], { allowFail: true });
  if (!diff) {
    console.log('Profile README already up-to-date; nothing to push.');
    return;
  }

  run('git', ['config', 'user.name', 'Zodiachz']);
  run('git', ['config', 'user.email', 'mebarkiakram37@gmail.com']);
  run('git', ['commit', '-m', 'Update profile cards']);

  if (args.noPush) {
    console.log('Committed locally (--no-push set).');
    return;
  }

  run('git', ['push', 'origin', 'main']);
  console.log('Profile README updated and pushed to Zodiachz/Zodiachz.');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
