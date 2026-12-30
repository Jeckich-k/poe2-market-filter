import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const repository = 'https://github.com/Jeckich-k/poe2-market-filter.git';
const upstream = 'refs/remotes/origin/main';

async function git(cwd: string, ...args: string[]): Promise<string> {
  const { stdout } = await exec('git', args, {
    cwd, windowsHide: true, timeout: 60_000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' }
  });
  return stdout.trim();
}

async function npm(cwd: string, args: string[]): Promise<void> {
  // Only fixed npm arguments are passed to cmd.exe on Windows.
  await exec('npm', args, {
    cwd, windowsHide: true, timeout: 300_000, shell: process.platform === 'win32'
  });
}

async function checkLocal(cwd: string): Promise<string> {
  const branch = await git(cwd, 'rev-parse', '--abbrev-ref', 'HEAD').catch(() => '');
  if (!branch) throw new Error('Для обновления нужны Git и копия проекта, установленная через git clone.');
  if (branch !== 'main') throw new Error('Для обновления переключитесь на ветку main.');
  const url = await git(cwd, 'config', '--get', 'remote.origin.url').catch(() => '');
  if (![repository, repository.slice(0, -4), 'git@github.com:Jeckich-k/poe2-market-filter.git'].includes(url)) {
    throw new Error('Подключите origin к репозиторию Jeckich-k/poe2-market-filter на GitHub.');
  }
  if (await git(cwd, 'status', '--porcelain', '--untracked-files=no')) {
    throw new Error('В исходном коде есть локальные изменения. Сохраните их в отдельной ветке перед обновлением.');
  }
  return git(cwd, 'rev-parse', 'HEAD');
}

// Swap only generated directories. Restore them if the fast-forward fails.
async function install(cwd: string, stage: string, target: string, depsChanged: boolean) {
  const swapped: string[] = [];
  try {
    for (const dir of depsChanged ? ['node_modules', 'dist'] : ['dist']) {
      const current = path.join(cwd, dir);
      await fs.rename(current, path.join(stage, 'previous-' + dir));
      swapped.push(dir);
      await fs.rename(path.join(stage, dir), current);
    }
    await git(cwd, 'merge', '--ff-only', '--no-overwrite-ignore', target);
  } catch {
    for (const dir of swapped.reverse()) {
      const current = path.join(cwd, dir);
      await fs.rename(current, path.join(stage, dir)).catch((err) => {
        if (err.code !== 'ENOENT') throw err;
      });
      await fs.rename(path.join(stage, 'previous-' + dir), current);
    }
    return false;
  }
  return true;
}

export async function applyGithubUpdate(cwd = process.cwd()) {
  const head = await checkLocal(cwd);
  try {
    await git(cwd, 'fetch', '--no-tags', 'origin', 'refs/heads/main:' + upstream);
  } catch {
    throw new Error('Не удалось связаться с GitHub. Проверьте подключение к интернету и повторите попытку.');
  }
  const target = await git(cwd, 'rev-parse', upstream);
  const currentCommit = target.slice(0, 7);
  if (head === target) {
    return { updated: false, currentCommit, message: 'Уже установлена последняя версия.' };
  }
  try {
    await git(cwd, 'merge-base', '--is-ancestor', head, target);
  } catch {
    throw new Error('В локальной ветке есть свои коммиты. Автоматическое обновление остановлено.');
  }

  const paths = (await git(cwd, 'diff', '--name-only', '--no-renames', '-z', head, target)).split('\0');
  if (paths.some(file => /^(data|output|dist|node_modules)(\/|$)|\.filter$/i.test(file))) {
    throw new Error('Обновление затрагивает локальные данные. Установка отменена.');
  }
  const depsChanged = paths.some(file => ['package.json', 'package-lock.json'].includes(file));
  const stage = await fs.mkdtemp(path.join(cwd, '.poe-update-'));
  let cleanup = true;
  try {
    await git(cwd, 'worktree', 'add', '--detach', stage, target);
    try {
      // Without dependency changes npm and TypeScript resolve the parent node_modules.
      if (depsChanged) await npm(stage, ['ci', '--include=dev', '--no-audit', '--no-fund']);
      await npm(stage, ['run', 'build']);
      await fs.access(path.join(stage, 'dist/index.js'));
      await fs.access(path.join(stage, 'dist/web/index.html'));
    } catch {
      throw new Error('Не удалось собрать обновление. Текущая версия сохранена. Проверьте доступ к npm и повторите попытку.');
    }
    if (await checkLocal(cwd) !== head) throw new Error('Локальная версия изменилась во время сборки. Попробуйте снова.');
    cleanup = false;
    const installed = await install(cwd, stage, target, depsChanged);
    cleanup = true;
    if (!installed) throw new Error('Не удалось заменить файлы. Закройте программы, занявшие файлы проекта, и проверьте локальные изменения.');
  } finally {
    // Keep recovery files if Windows refused to move a directory during installation.
    if (cleanup) await git(cwd, 'worktree', 'remove', '--force', stage).catch(() => {});
  }
  return { updated: true, currentCommit, message: 'Обновление установлено.' };
}
