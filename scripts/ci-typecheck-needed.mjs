#!/usr/bin/env node
/**
 * Does a deploy build job need to typecheck before its Docker build?
 *
 *   node scripts/ci-typecheck-needed.mjs <pnpm workspace name>
 *
 * Prints `needed=true|false` for GITHUB_OUTPUT. `false` only when the image
 * build itself typechecks: the workspace's `build` script runs `tsc`, and its
 * Dockerfile runs that script. A type error then fails the same job before
 * anything is pushed, so checking first only installed the whole workspace and
 * compiled it twice (about a minute on each of ~45 build jobs).
 *
 * Anything it cannot prove (an unknown name, no Dockerfile, an `astro build`
 * with no tsc) answers `true`.
 *
 * Zero dependencies: runs before `pnpm install`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOTS = ['server', 'lite', 'app', 'portals', 'website'];
const RUNS_TSC = /(?:^|[\s/])tsc(?:\s|$)/;

const manifestAt = (dir) => {
  const file = path.join(dir, 'package.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
};

/** The roots and their direct children that declare a package. */
function candidates(repo) {
  return ROOTS.flatMap((root) => {
    const dir = path.join(repo, root);
    if (!existsSync(dir)) return [];
    const children = readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(dir, entry.name));
    return [dir, ...children];
  });
}

/** True when a `RUN` line of the Dockerfile runs the workspace's `build` script. */
function imageRunsBuild(dockerfile, name) {
  return dockerfile.split(/\r?\n/).some((line) => {
    if (!line.startsWith('RUN ')) return false;
    return line.includes(`pnpm --filter ${name} build`) || line.includes('npm run build');
  });
}

export function typecheckNeeded(name, repo = '.') {
  const dir = candidates(repo).find((candidate) => manifestAt(candidate)?.name === name);
  if (!dir) return true;
  const dockerfile = path.join(dir, 'Dockerfile');
  if (!RUNS_TSC.test(manifestAt(dir).scripts?.build ?? '') || !existsSync(dockerfile)) return true;
  return !imageRunsBuild(readFileSync(dockerfile, 'utf8'), name);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const name = process.argv[2];
  if (!name) {
    console.error('usage: ci-typecheck-needed.mjs <workspace name>');
    process.exit(2);
  }
  process.stdout.write(`needed=${typecheckNeeded(name)}\n`);
}
