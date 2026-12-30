/**
 * Behaviour of deploy/redeploy.sh, run for real against a fake `docker` that
 * remembers its images and can hit Docker Hub's pull limit.
 * Run with `node --test scripts/lib/redeploy.test.mjs`.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const DEPLOY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../deploy');

// Images live as one file per tag (the file holds the image's id). `compose
// config` lists another service first, as compose does when one depends on it.
const FAKE_DOCKER = `#!/usr/bin/env bash
echo "$*" >> "$FAKE/docker.log"
img() { echo "$FAKE/images/$(echo "$1" | tr '/:' '__')"; }
case "$1 $2" in
  "compose config")
    [ "$3" = "nameless" ] && { printf 'services:\\n  nameless:\\n    build: .\\n'; exit 0; }
    name="$3"; [ "$3" = "open-wa-baileys" ] && name=open-wa
    printf 'services:\\n  mongo:\\n    image: mongo:8.0\\n  %s:\\n    environment:\\n      image: not-this\\n    image: me/duncit-%s:staging\\n    ports: []\\nnetworks:\\n  default:\\n    name: x\\n' "$3" "$name"
    ;;
  "compose pull"|"compose up") ;;
  "image inspect") [ -f "$(img "$3")" ] || exit 1 ;;
  "image prune"|"system df") ;;
  "inspect --format")
    case "$3" in *State.Running*) [ -f "$FAKE/stopped" ] && echo false || echo true ;; *Config.Image*) echo "me/duncit-\${4#duncit-staging-}:staging" ;; *) echo "sha-old" ;; esac
    ;;
  "pull "*)
    left="$(cat "$FAKE/quota")"
    if [ "$left" -le 0 ]; then echo "You have reached your pull rate limit" >&2; exit 1; fi
    echo $((left - 1)) > "$FAKE/quota"
    echo "new" > "$(img "$2")"
    ;;
  "tag "*) if [ -f "$(img "$2")" ]; then cp "$(img "$2")" "$(img "$3")"; else echo "old" > "$(img "$3")"; fi ;;
  "rmi "*) rm "$(img "$2")" ;;
esac
`;

/** A stack dir, a fake docker and the real scripts; `quota` is how many pulls Docker Hub still allows. */
function sandbox({ quota = 100 } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'redeploy-'));
  const stack = path.join(root, 'stack');
  const bin = path.join(root, 'bin');
  for (const dir of [stack, bin, path.join(root, 'images')]) mkdirSync(dir);
  const setQuota = (n) => writeFileSync(path.join(root, 'quota'), `${n}\n`);
  setQuota(quota);
  const add = (name, body) => {
    writeFileSync(path.join(bin, name), body);
    chmodSync(path.join(bin, name), 0o755);
  };
  add('docker', FAKE_DOCKER);
  for (const quiet of ['ss', 'sleep', 'df', 'du']) add(quiet, '#!/usr/bin/env bash\nexit 0\n');

  const run = (script, env) => {
    writeFileSync(path.join(root, 'docker.log'), '');
    const out = spawnSync('bash', [path.join(DEPLOY, script)], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        FAKE: root.replaceAll('\\', '/'),
        STACK_DIR: stack.replaceAll('\\', '/'),
        CONTAINER_PREFIX: 'duncit-staging-',
        PORT_OFFSET: '100',
        ...env,
      },
    });
    const calls = readFileSync(path.join(root, 'docker.log'), 'utf8').trim().split('\n').filter(Boolean);
    return { ...out, text: out.stdout + out.stderr, calls, pulls: calls.filter((c) => c.startsWith('pull ')) };
  };
  const image = (ref) => {
    const file = path.join(root, 'images', ref.replace(/[/:]/g, '_'));
    return existsSync(file) ? readFileSync(file, 'utf8').trim() : null;
  };
  const records = () => readdirSync(path.join(stack, '.pulled')).sort();
  const stopContainers = () => writeFileSync(path.join(root, 'stopped'), '');
  return { run, image, records, setQuota, stopContainers };
}

const release = (tag, services, runId = 'run-1') => ({ RELEASE_TAG: tag, SERVICES: services, DEPLOY_RUN_ID: runId });

describe('deploy/redeploy.sh', () => {
  it('downloads the commit-tagged image and starts the service on it', () => {
    const box = sandbox();
    const out = box.run('redeploy.sh', release('staging-a', 'tech'));
    assert.equal(out.status, 0, out.text);
    assert.deepEqual(out.pulls, ['pull me/duncit-tech:staging-a']);
    assert.equal(box.image('me/duncit-tech:staging'), 'new');
    const pulled = out.calls.indexOf('tag me/duncit-tech:staging-a me/duncit-tech:staging');
    const started = out.calls.indexOf('compose up -d --no-deps tech');
    assert.ok(pulled > 0 && started > pulled, out.calls.join('\n'));
    assert.deepEqual(box.records(), ['tech']);
  });

  it('carries on after the pull limit and a rollback, downloading only what is missing', () => {
    const box = sandbox({ quota: 2 });
    const first = box.run('redeploy.sh', release('staging-a', 'tech crm hr', 'run-1'));
    assert.equal(first.status, 1);
    assert.match(first.text, /pull rate limit/);
    assert.ok(!first.calls.includes('compose up -d --no-deps hr'), 'hr must be left running as it was');

    const back = box.run('rollback.sh', { ACTION: 'rollback', SERVICES: 'tech crm hr', DEPLOY_RUN_ID: 'run-1' });
    assert.equal(back.status, 0, back.text);
    assert.equal(box.image('me/duncit-tech:staging'), 'old', 'the old image is back');
    assert.equal(box.image('me/duncit-tech:staging-a'), 'new', 'the download is kept');

    box.setQuota(1);
    const again = box.run('redeploy.sh', release('staging-a', 'tech crm hr', 'run-2'));
    assert.equal(again.status, 0, again.text);
    assert.deepEqual(again.pulls, ['pull me/duncit-hr:staging-a']);
    for (const s of ['tech', 'crm', 'hr']) assert.equal(box.image(`me/duncit-${s}:staging`), 'new');
  });

  it('leaves alone, on a retry of the same run, what that run already started', () => {
    const box = sandbox({ quota: 1 });
    assert.equal(box.run('redeploy.sh', release('staging-a', 'tech crm')).status, 1);
    box.setQuota(1);
    const retry = box.run('redeploy.sh', release('staging-a', 'tech crm'));
    assert.equal(retry.status, 0, retry.text);
    assert.match(retry.stdout, /tech: this run has already started it/);
    assert.ok(!retry.calls.includes('compose up -d --no-deps tech'), retry.calls.join('\n'));
    assert.ok(retry.calls.includes('compose up -d --no-deps crm'), retry.calls.join('\n'));
  });

  it('starts a service again when another run started it, or when it has stopped', () => {
    const box = sandbox();
    box.run('redeploy.sh', release('staging-a', 'tech', 'run-1'));
    const next = box.run('redeploy.sh', release('staging-a', 'tech', 'run-2'));
    assert.ok(next.calls.includes('compose up -d --no-deps tech'), next.calls.join('\n'));
    box.stopContainers();
    const retry = box.run('redeploy.sh', release('staging-a', 'tech', 'run-2'));
    assert.ok(retry.calls.includes('compose up -d --no-deps tech'), retry.calls.join('\n'));
  });

  it('downloads an image two containers share only once', () => {
    const box = sandbox();
    const out = box.run('redeploy.sh', release('staging-a', 'open-wa'));
    assert.equal(out.status, 0, out.text);
    assert.deepEqual(out.pulls, ['pull me/duncit-open-wa:staging-a']);
    assert.match(out.stdout, /open-wa-baileys: me\/duncit-open-wa:staging-a is already here/);
  });

  it('drops what another release downloaded before downloading its own', () => {
    const box = sandbox({ quota: 1 });
    box.run('redeploy.sh', release('staging-a', 'tech crm', 'run-1'));
    box.setQuota(5);
    const out = box.run('redeploy.sh', release('staging-b', 'crm', 'run-2'));
    assert.equal(out.status, 0, out.text);
    assert.equal(box.image('me/duncit-tech:staging-a'), null);
    assert.deepEqual(box.records(), ['crm']);
  });

  it('forgets the commit tags once the deploy is healthy', () => {
    const box = sandbox();
    box.run('redeploy.sh', release('staging-a', 'tech'));
    const out = box.run('rollback.sh', { ACTION: 'release', SERVICES: 'tech' });
    assert.equal(out.status, 0, out.text);
    assert.equal(box.image('me/duncit-tech:staging-a'), null);
    assert.equal(box.image('me/duncit-tech:staging'), 'new', 'the running image stays');
    assert.deepEqual(box.records(), []);
  });

  it('pulls the moving tag on a manual run without a release', () => {
    const box = sandbox();
    const out = box.run('redeploy.sh', { SERVICES: 'tech' });
    assert.equal(out.status, 0, out.text);
    assert.ok(out.calls.includes('compose pull tech'));
    assert.deepEqual(out.pulls, []);
  });

  it('stops before touching a service compose names no image for', () => {
    const box = sandbox();
    const src = readFileSync(path.join(DEPLOY, 'redeploy.sh'), 'utf8');
    const copy = path.join(mkdtempSync(path.join(tmpdir(), 'redeploy-src-')), 'redeploy.sh');
    writeFileSync(copy, src.replace('ALL_SERVICES=(server ', 'ALL_SERVICES=(nameless server '));
    const out = box.run(path.relative(DEPLOY, copy), release('staging-a', 'nameless'));
    assert.equal(out.status, 1);
    assert.match(out.text, /::error::nameless: compose names no image for it/);
    assert.ok(!out.calls.some((c) => c.startsWith('rm ') || c.startsWith('compose up -d --no-deps nameless')));
  });

  it('restarts nothing when nothing was rebuilt', () => {
    const out = sandbox().run('redeploy.sh', release('staging-a', ''));
    assert.equal(out.status, 0);
    assert.match(out.stdout, /No services to restart/);
    assert.deepEqual(out.pulls, []);
  });
});
