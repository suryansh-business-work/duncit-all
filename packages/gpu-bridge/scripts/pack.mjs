// Builds the bridge and packs it into a folder the Marketing portal serves:
//
//   node scripts/pack.mjs ../../portals/marketing/dist/gpu-bridge
//
// The result is duncit-gpu-bridge-<version>.tgz, which a marketer runs with
//   npx --yes https://marketing.duncit.com/gpu-bridge/duncit-gpu-bridge-<version>.tgz start --code …
// The version is in the name because npx keeps what it downloaded by address.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.resolve(process.argv[2] ?? path.join(root, 'dist-pack'));
const tsc = path.join(path.dirname(createRequire(path.join(root, 'package.json')).resolve('typescript/package.json')), 'bin', 'tsc');

fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true });
execFileSync(process.execPath, [tsc, '-p', path.join(root, 'tsconfig.json')], { cwd: root, stdio: 'inherit' });

fs.mkdirSync(target, { recursive: true });
// npm is a script on Windows and a program elsewhere; its own JS entry is the same everywhere.
const npm = process.env.npm_execpath?.endsWith('npm-cli.js')
  ? process.env.npm_execpath
  : path.join(path.dirname(process.execPath), process.platform === 'win32' ? 'node_modules/npm/bin/npm-cli.js' : '../lib/node_modules/npm/bin/npm-cli.js');
execFileSync(process.execPath, [npm, 'pack', '--pack-destination', target], { cwd: root, stdio: 'inherit' });
console.log(`packed into ${target}`);
