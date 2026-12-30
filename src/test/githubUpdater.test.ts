import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { applyGithubUpdate } from '../server/githubUpdater.js';

function git(cwd: string, ...args: string[]) {
  return execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args],
    { cwd, windowsHide: true, encoding: 'utf8' }).trim();
}

async function setup(t: TestContext) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'poe updater '));
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 3 }));
  const src = path.join(root, 'source');
  const app = path.join(root, 'installed app');
  const url = 'https://github.com/Jeckich-k/poe2-market-filter.git';
  git(root, 'init', '-q', '-b', 'main', src);
  const commit = async (name: string, content: string) => {
    await fs.writeFile(path.join(src, name), content);
    git(src, 'add', name);
    git(src, 'commit', '-qm', name);
  };
  await commit('.gitignore', 'dist/\ndata/\nnode_modules/\n.poe-update-*/\n');
  await commit('package.json', JSON.stringify({name:'fixture', version:'1.0.0', scripts:{ build:'node build.cjs' }}));
  await commit('build.cjs', 'process.exit(1);');
  git(root, 'clone', '-q', src, app);
  git(app, 'remote', 'set-url', 'origin', url);
  git(app, 'config', 'url.' + pathToFileURL(src).href + '.insteadOf', url);
  for (const dir of ['data', 'dist', 'node_modules']) await fs.mkdir(path.join(app, dir));
  await fs.writeFile(path.join(app, 'data/config.json'), 'personal');
  await fs.writeFile(path.join(app, 'dist/index.js'), 'old');
  return { app, src, commit, read: (file: string) => fs.readFile(path.join(app, file), 'utf8') };
}

const build = `
const fs = require('node:fs');
fs.mkdirSync('dist/web', {recursive:true});
fs.writeFileSync('dist/index.js', 'new');
fs.writeFileSync('dist/web/index.html', 'new');
`;

test('failed build can be retried, then fast-forwards and preserves user data', async t => {
  const { app, src, commit, read } = await setup(t);
  const old = git(app, 'rev-parse', 'HEAD');
  await commit('readme.txt', 'change');
  await assert.rejects(applyGithubUpdate(app), /собрать/);
  assert.equal(git(app, 'rev-parse', 'HEAD'), old);
  assert.equal(await read('dist/index.js'), 'old');
  await commit('build.cjs', build);
  assert.equal((await applyGithubUpdate(app)).updated, true);
  assert.equal(git(app, 'rev-parse', 'HEAD'), git(src, 'rev-parse', 'HEAD'));
  assert.equal(await read('dist/index.js'), 'new');
  assert.equal(await read('data/config.json'), 'personal');
  assert.equal((await applyGithubUpdate(app)).updated, false);
  assert.equal((await fs.readdir(app)).some(name => name.startsWith('.poe-update-')), false);
});

test('rejects local changes and untrusted origins', async t => {
  const { app } = await setup(t);
  await fs.writeFile(path.join(app, 'build.cjs'), 'local edits');
  await assert.rejects(applyGithubUpdate(app), /локальные изменения/);
  git(app, 'remote', 'set-url', 'origin', 'https://example.invalid/another.git');
  await assert.rejects(applyGithubUpdate(app), /origin/);
});

test('a lockfile change installs dependencies and replaces the old build', async t => {
  const { app, commit, read } = await setup(t);
  await commit('package-lock.json', JSON.stringify({
    name: 'fixture', version: '1.0.0', lockfileVersion: 3, packages: { '': { name: 'fixture', version: '1.0.0' } }
  }));
  await commit('build.cjs', build + "fs.mkdirSync('node_modules',{recursive:true}); fs.writeFileSync('node_modules/marker','fresh');");
  assert.equal((await applyGithubUpdate(app)).updated, true);
  assert.equal(await read('node_modules/marker'), 'fresh');
  assert.equal(await read('data/config.json'), 'personal');
});

test('a conflicting untracked file blocks installation and restores dist', async t => {
  const { app, commit, read } = await setup(t);
  const old = git(app, 'rev-parse', 'HEAD');
  await fs.writeFile(path.join(app, 'notes.txt'), 'local');
  await commit('notes.txt', 'upstream');
  await commit('build.cjs', build);
  await assert.rejects(applyGithubUpdate(app), /заменить/);
  assert.equal(git(app, 'rev-parse', 'HEAD'), old);
  assert.equal(await read('notes.txt'), 'local');
  assert.equal(await read('dist/index.js'), 'old');
});

test('rejects incoming files under data', async t => {
  const { app, src, commit, read } = await setup(t);
  await commit('.gitignore', 'dist/\n');
  await fs.mkdir(path.join(src, 'data'));
  await commit('data/config.json', 'remote');
  await assert.rejects(applyGithubUpdate(app), /локальные данные/);
  assert.equal(await read('data/config.json'), 'personal');
});
