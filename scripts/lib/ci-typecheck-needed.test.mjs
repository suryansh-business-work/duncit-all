/** Run with `node --test scripts/lib/ci-typecheck-needed.test.mjs`. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { typecheckNeeded } from '../ci-typecheck-needed.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../ci-typecheck-needed.mjs', import.meta.url));

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'typecheck-'));
  const workspace = (dir, name, build, dockerfile) => {
    mkdirSync(path.join(root, dir), { recursive: true });
    writeFileSync(path.join(root, dir, 'package.json'), JSON.stringify(build ? { name, scripts: { build } } : { name }));
    if (dockerfile) writeFileSync(path.join(root, dir, 'Dockerfile'), dockerfile);
  };
  workspace('portals/vite', 'vite', 'tsc -b && vite build', 'FROM node\nRUN pnpm --filter vite build\n');
  workspace('server', 'server', 'node node_modules/typescript/bin/tsc -p tsconfig.json', 'RUN cd server && npm run build\n');
  workspace('website/astro', 'astro', 'astro build', 'RUN pnpm --filter astro build\n');
  workspace('portals/no-image', 'no-image', 'tsc -b && vite build');
  workspace('portals/other-run', 'other-run', 'tsc -b && vite build', 'RUN pnpm install\n# pnpm --filter other-run build\n');
  workspace('portals/no-build', 'no-build', '', 'RUN pnpm --filter no-build build\n');
  mkdirSync(path.join(root, 'app', 'not-a-package'), { recursive: true });
  return root;
}

describe('typecheckNeeded', () => {
  const root = fixture();

  it('is not needed when the image build runs tsc, by either way of calling the build', () => {
    assert.equal(typecheckNeeded('vite', root), false);
    assert.equal(typecheckNeeded('server', root), false);
  });

  it('is needed whenever the image cannot be shown to typecheck', () => {
    for (const name of ['astro', 'no-image', 'other-run', 'no-build', 'unknown']) {
      assert.equal(typecheckNeeded(name, root), true, name);
    }
  });
});

describe('the command the portal-ci action runs', () => {
  const cli = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: REPO, encoding: 'utf8' });

  it('answers in GITHUB_OUTPUT form', () => {
    assert.equal(cli('admin').stdout, 'needed=false\n');
    assert.equal(cli('ads-website').stdout, 'needed=true\n');
  });

  it('refuses to run without a workspace name', () => {
    const run = cli();
    assert.equal(run.status, 2);
    assert.match(run.stderr, /usage/);
  });
});

describe('deploy.yml', () => {
  it('only skips the typecheck in a job that builds that very image', () => {
    const jobs = readFileSync(path.join(REPO, '.github/workflows/deploy.yml'), 'utf8').split(/\n(?= {2}[a-z0-9-]+:\n)/);
    const guarded = jobs.filter((job) => job.includes('uses: ./.github/actions/portal-ci'));
    assert.ok(guarded.length > 40);
    for (const job of guarded) {
      const name = /workspace: (\S+)/.exec(job)[1];
      if (typecheckNeeded(name, REPO)) continue;
      const dockerfile = /--file (\S+Dockerfile)/.exec(job)[1];
      const manifest = JSON.parse(readFileSync(path.join(REPO, path.dirname(dockerfile), 'package.json'), 'utf8'));
      assert.equal(manifest.name, name, job.split(':')[0].trim());
    }
  });
});
