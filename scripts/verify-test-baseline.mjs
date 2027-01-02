#!/usr/bin/env node
/**
 * Test-failure ratchet.
 *
 * The suites already run on every staging push (sonar.yml's coverage jobs),
 * but nothing failed when they went red — so 330-odd test files had drifted
 * red without anyone seeing it, and a new break looked exactly like the old
 * ones. Making every red suite blocking at once would turn every push red for
 * every session until all of them are fixed.
 *
 * So, like the duplication and hardcoded-copy gates, this is a RATCHET:
 * `scripts/test-failure-baseline.json` lists the test files that were already
 * failing, and the run fails only when a file OUTSIDE that list fails. A
 * baseline file that passes again is reported so it can be dropped; drop them
 * with `--update`, never add to the list by hand to get a push through.
 *
 * Input is the full per-workspace log that scripts/ci-coverage-run.sh writes
 * (one `<workspace>.log` per workspace, or one `<workspace>.shard<i>.log` per
 * part when the workspace ran in parts — read together), or `label=path` for a single log such
 * as the native app's jest output. jest and vitest both print `FAIL <file>`;
 * jest may put a project name (`unit`, `integration`) in front of the file.
 *
 *   node scripts/verify-test-baseline.mjs test-logs
 *   node scripts/verify-test-baseline.mjs mobile-app=app/mobile-app/jest-coverage.log
 *   node scripts/verify-test-baseline.mjs --update <same inputs>
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = path.join(repoRoot, 'scripts', 'test-failure-baseline.json');
// `.cy.` too: the form schema suites (`<form>.form.cy.ts`) run under vitest.
const FAIL_LINE = /^\s*FAIL\s+(?:[a-z-]+\s+)?(\S+\.(?:test|spec|cy)\.[cm]?[jt]sx?)\b/;

/** Every test file a runner log reports as failing. */
export function failingFiles(log) {
  const files = new Set();
  for (const raw of log.split(/\r?\n/)) {
    const match = FAIL_LINE.exec(raw.replaceAll(/\u001b\[[0-9;]*m/g, ''));
    if (match) files.add(match[1]);
  }
  return [...files].sort((a, b) => a.localeCompare(b));
}

/**
 * The first lines a runner printed under `FAIL <file>` — enough to say why it failed.
 *
 * jest prints a file's captured console output (`● Console`) BEFORE its failing
 * tests, and one noisy import (expo-notifications' warning, say) used to fill
 * the whole excerpt with log lines, so the annotation never reached the
 * assertion. Console blocks are skipped up to the next `● <suite> › <test>`.
 */
export function failureExcerpt(log, file, maxLines = 25) {
  const lines = log.replaceAll(/\u001b\[[0-9;]*m/g, '').split(/\r?\n/);
  const start = lines.findIndex((line) => FAIL_LINE.exec(line)?.[1] === file);
  if (start < 0) return '';
  const excerpt = [];
  let inConsole = false;
  for (const line of lines.slice(start + 1)) {
    if (/^\s*(?:PASS|FAIL)\s/.test(line) || excerpt.length >= maxLines) break;
    if (/^\s*● /.test(line)) inConsole = /^\s*● Console\s*$/.test(line);
    if (!inConsole && line.trim()) excerpt.push(line.trimEnd());
  }
  return excerpt.join('\n');
}

/**
 * A GitHub Actions error annotation per newly failing file. The job log needs an
 * authenticated client to read; annotations are on the public check-run, so the
 * reason a push went red can be read from anywhere.
 */
function workflowCommand(level, title, message) {
  if (!process.env.GITHUB_ACTIONS) return;
  const escape = (s) => s.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  console.log(`::${level} title=${escape(title)}::${escape(message)}`);
}

function annotate(label, file, log) {
  const excerpt = failureExcerpt(log, file);
  workflowCommand('error', `New test failure: ${label}`, `${label}: ${file}\n${excerpt}`);
}

/** ONE warning per log for the files still failing inside the baseline — GitHub
 * caps annotations per step, and these are the debt the baseline exists to shrink. */
function annotateBaselined(label, files, log) {
  if (files.length === 0) return;
  const body = files.map((f) => `${f}\n${failureExcerpt(log, f, 8)}`).join('\n\n');
  workflowCommand('warning', `Baselined failures: ${label}`, body);
}

const PART = /\.shard\d+$/;

/** `{ label, file, stem }` for one log in a directory; a part's label is its workspace's. */
function dirLog(dir, name) {
  const stem = path.basename(name, '.log');
  return { label: stem.replace(PART, ''), file: path.join(dir, name), stem };
}

/** Every log the arguments name. `stem` is the name its results file was written under. */
function logInputs(args) {
  return args.flatMap((arg) => {
    const eq = arg.indexOf('=');
    if (eq > 0) return [{ label: arg.slice(0, eq), file: arg.slice(eq + 1), stem: arg.slice(0, eq) }];
    if (!existsSync(arg)) return [];
    if (!statSync(arg).isDirectory()) return [dirLog(path.dirname(arg), path.basename(arg))];
    return readdirSync(arg)
      .filter((name) => name.endsWith('.log'))
      .map((name) => dirLog(arg, name));
  });
}

/** One workspace's log(s) against its baseline entry: what newly fails, and what passes again. */
function compareLog(label, files, known) {
  const log = files.map((file) => readFileSync(file, 'utf8')).join('\n');
  const failing = failingFiles(log);
  const newlyFailing = failing.filter((f) => !known.has(f));
  for (const f of newlyFailing) annotate(label, f, log);
  annotateBaselined(label, failing.filter((f) => known.has(f)), log);
  return {
    failing,
    added: newlyFailing.map((f) => `${label}: ${f}`),
    fixed: [...known].filter((f) => !failing.includes(f)).map((f) => `${label}: ${f}`),
  };
}

/**
 * Why a workspace's runner died before writing its report, or '' when it did not. A crash prints
 * no `FAIL` line, so the server's run, killed by an out-of-memory abort from 2026-11-28 on, passed
 * this ratchet with not one test checked. ci-coverage-run.sh writes `results/<label>.unit.json`
 * beside each log; `has_results: false` there is a run that died or timed out before reporting.
 */
export function runnerDied(logFile, label) {
  const results = path.join(path.dirname(logFile), 'results', `${label}.unit.json`);
  if (!existsSync(results)) return '';
  const unit = JSON.parse(readFileSync(results, 'utf8'));
  return unit.has_results === false ? unit.error || 'The runner wrote no results.' : '';
}

/** Rewrite the baseline keeping only entries still failing — it only ever shrinks:
 * a file failing now that was not before is a regression to fix, not a line to add. */
function shrinkBaseline(baseline, results) {
  for (const { label, known, failing } of results) {
    const kept = [...known].filter((f) => failing.includes(f)).sort((a, b) => a.localeCompare(b));
    if (kept.length > 0) baseline[label] = kept;
    else delete baseline[label];
  }
  const sorted = Object.fromEntries(Object.entries(baseline).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(BASELINE, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`verify-test-baseline: baseline now lists ${Object.values(sorted).flat().length} file(s)`);
}

function printList(write, heading, items) {
  if (items.length === 0) return;
  write(heading);
  for (const item of items) write(`  ${item}`);
}

function main() {
  const args = process.argv.slice(2);
  const inputs = logInputs(args.filter((a) => a !== '--update'));
  if (inputs.length === 0) {
    console.error('verify-test-baseline: no test logs found in', args.join(' '));
    process.exit(1);
  }
  const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {};
  const labels = [...new Set(inputs.map((input) => input.label))];
  const results = labels.map((label) => {
    const known = new Set(baseline[label] ?? []);
    const files = inputs.filter((input) => input.label === label).map((input) => input.file);
    return { label, known, ...compareLog(label, files, known) };
  });
  // Any part that died counts for its whole workspace.
  const deaths = new Map(
    inputs.map(({ label, file, stem }) => [label, runnerDied(file, stem)]).filter(([, why]) => why)
  );
  // A run that died never reached most of its files, so their missing FAIL lines say nothing:
  // they are neither "passing again" nor dropped from the baseline.
  const finished = results.filter((r) => !deaths.has(r.label));
  const added = results.flatMap((r) => r.added);
  const fixed = finished.flatMap((r) => r.fixed);
  if (args.includes('--update')) shrinkBaseline(baseline, finished);
  printList(console.log, `verify-test-baseline: ${fixed.length} baselined file(s) pass now — run with --update to drop them:`, fixed);
  const died = [...deaths].map(([label, why]) => `${label}: ${why}`);
  for (const line of died) workflowCommand('error', 'Test run died before reporting', line);
  printList(console.error, `verify-test-baseline: ${died.length} test run(s) died before reporting, so none of their tests were checked:`, died);
  if (added.length > 0) {
    printList(console.error, `verify-test-baseline: ${added.length} test file(s) fail that were passing before:`, added);
    console.error('Fix the test or the code it covers. The baseline only ever shrinks.');
  }
  if (added.length > 0 || died.length > 0) process.exit(1);
  console.log(`verify-test-baseline: no new failures across ${inputs.length} log(s)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
