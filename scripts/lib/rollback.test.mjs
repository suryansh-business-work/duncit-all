/**
 * Behaviour of deploy/rollback.sh, run for real against a fake `docker` that
 * records every call. Run with `node --test scripts/lib/rollback.test.mjs`.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../deploy/rollback.sh');

/** A stack dir, a fake docker on PATH, and a way to run the script in it. */
function sandbox({ failCompose = false } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'rollback-'));
  const stack = path.join(root, 'stack');
  const bin = path.join(root, 'bin');
  const log = path.join(root, 'docker.log');
  mkdirSync(path.join(stack, '.rollback'), { recursive: true });
  mkdirSync(bin);
  writeFileSync(log, '');
  const fake = [
    '#!/usr/bin/env bash',
    `echo "$*" >> "${log.replace(/\\/g, '/')}"`,
    failCompose ? 'if [ "$1" = "compose" ]; then exit 1; fi' : '',
    'exit 0',
    '',
  ].join('\n');
  writeFileSync(path.join(bin, 'docker'), fake);
  chmodSync(path.join(bin, 'docker'), 0o755);

  const record = (service, runId) =>
    writeFileSync(
      path.join(stack, '.rollback', service),
      `me/duncit-${service}:staging me/duncit-${service}:rollback-duncit-staging ${runId}\n`,
    );
  const run = (env) =>
    spawnSync('bash', [SCRIPT], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        STACK_DIR: stack,
        CONTAINER_PREFIX: 'duncit-staging-',
        ...env,
      },
    });
  const calls = () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean);
  const hasRecord = (service) => existsSync(path.join(stack, '.rollback', service));
  return { record, run, calls, hasRecord };
}

describe('deploy/rollback.sh', () => {
  it('rolls a service back to the image this run kept, then drops the record', () => {
    const box = sandbox();
    box.record('tech', 'run-1');
    const out = box.run({ ACTION: 'rollback', SERVICES: 'tech', DEPLOY_RUN_ID: 'run-1' });
    assert.equal(out.status, 0, out.stdout + out.stderr);
    assert.deepEqual(box.calls(), [
      'rm -f duncit-staging-tech',
      'tag me/duncit-tech:rollback-duncit-staging me/duncit-tech:staging',
      'compose up -d --no-deps --pull never tech',
      'rmi me/duncit-tech:rollback-duncit-staging',
      // The closing container listing, so the deploy log shows the result.
      'ps --format table {{.Names}}\\t{{.Status}}',
    ]);
    assert.equal(box.hasRecord('tech'), false);
    assert.match(out.stdout, /Rolled back: tech/);
  });

  it('never restores an image an older, unfinished run kept', () => {
    const box = sandbox();
    box.record('crm', 'run-old');
    const out = box.run({ ACTION: 'rollback', SERVICES: 'crm', DEPLOY_RUN_ID: 'run-new' });
    assert.equal(out.status, 0);
    assert.ok(!box.calls().some((c) => c.startsWith('compose') || c.startsWith('tag')));
    assert.match(out.stdout, /belongs to run run-old, not this one/);
    assert.equal(box.hasRecord('crm'), false);
  });

  it('skips a service with no kept image (its first deploy)', () => {
    const box = sandbox();
    const out = box.run({ ACTION: 'rollback', SERVICES: 'mcp', DEPLOY_RUN_ID: 'run-1' });
    assert.equal(out.status, 0);
    assert.ok(!box.calls().some((c) => /^(tag|rm|rmi|compose) /.test(c)));
    assert.match(out.stdout, /mcp: no kept image/);
    assert.match(out.stdout, /Rolled back: nothing/);
  });

  it('fails loudly and keeps the record when the old container will not start', () => {
    const box = sandbox({ failCompose: true });
    box.record('server', 'run-1');
    const out = box.run({ ACTION: 'rollback', SERVICES: 'server', DEPLOY_RUN_ID: 'run-1' });
    assert.equal(out.status, 1);
    assert.match(out.stdout, /::error::server: rollback failed/);
    assert.equal(box.hasRecord('server'), true);
  });

  it('releases kept images after a healthy deploy, for comma separated services', () => {
    const box = sandbox();
    box.record('tech', 'run-1');
    box.record('crm', 'run-1');
    const out = box.run({ ACTION: 'release', SERVICES: 'tech,crm' });
    assert.equal(out.status, 0);
    assert.deepEqual(box.calls(), ['rmi me/duncit-tech:rollback-duncit-staging', 'rmi me/duncit-crm:rollback-duncit-staging']);
    assert.equal(box.hasRecord('tech') || box.hasRecord('crm'), false);
  });

  it('does nothing without services', () => {
    const out = sandbox().run({ ACTION: 'rollback', SERVICES: '' });
    assert.equal(out.status, 0);
    assert.match(out.stdout, /No services given/);
  });

  it('refuses an unknown action', () => {
    const box = sandbox();
    box.record('tech', 'run-1');
    const out = box.run({ ACTION: 'explode', SERVICES: 'tech' });
    assert.equal(out.status, 2);
    assert.match(out.stdout, /ACTION must be rollback or release/);
  });
});
