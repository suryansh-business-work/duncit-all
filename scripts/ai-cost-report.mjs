#!/usr/bin/env node
/**
 * Keeps ONE "AI cost" comment on a pull request: total input / output tokens,
 * the models used, and a cost table per model with the total, for the Claude
 * Code work behind the whole PR. Run it right after every push.
 *
 *   node scripts/ai-cost-report.mjs                 # PR of the current branch
 *   node scripts/ai-cost-report.mjs --pr 478        # a specific PR
 *   node scripts/ai-cost-report.mjs --dry-run       # print the comment, post nothing
 *
 * Each run measures only the commits after the one the comment already covers,
 * adds them to its totals and edits that comment in place; older AI-cost
 * comments (the earlier per-commit format) are removed. Running it twice
 * changes nothing. Needs `git` and an authenticated `gh`.
 * The measuring and pricing live in scripts/lib/ai-cost.mjs.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { MARKER_PREFIX, addModels, attribute, buildWindows, collectMessages, loadPricing, parseState, renderComment } from './lib/ai-cost.mjs';

const SEP = '\u001f';

function run(cmd, args, input) {
  return execFileSync(cmd, args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
}

function parseArgs(argv) {
  const args = { pr: null, dryRun: false, projectsDir: path.join(os.homedir(), '.claude', 'projects') };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--dry-run') args.dryRun = true;
    else if (flag === '--pr') args.pr = argv[++i];
    else if (flag === '--projects-dir') args.projectsDir = argv[++i];
    else throw new Error(`Unknown option ${flag}`);
  }
  if (args.pr !== null && !/^\d+$/.test(args.pr)) throw new Error('--pr takes a pull request number');
  return args;
}

/** Claude Code names a project's transcript folder after its path, every non-alphanumeric turned into "-". */
const slug = (dir) => dir.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();

/** Transcript folders for this checkout and every worktree of it (a session can run in either). */
function transcriptDirs(projectsDir) {
  const roots = new Set(
    run('git', ['worktree', 'list', '--porcelain'])
      .split('\n')
      .filter((line) => line.startsWith('worktree '))
      .map((line) => slug(line.slice('worktree '.length))),
  );
  const top = slug(run('git', ['rev-parse', '--show-toplevel']).trim());
  return fs
    .readdirSync(projectsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .filter((entry) => {
      const name = entry.name.toLowerCase();
      return roots.has(name) || name.startsWith(`${top}-`);
    })
    .map((entry) => path.join(projectsDir, entry.name));
}

/** Every transcript (subagent ones included) touched since `sinceMs`, merged per message id. */
function readMessages(dirs, sinceMs) {
  const messages = new Map();
  for (const dir of dirs) {
    for (const rel of fs.readdirSync(dir, { recursive: true })) {
      const file = path.join(dir, String(rel));
      if (!file.endsWith('.jsonl') || fs.statSync(file).mtimeMs < sinceMs) continue;
      collectMessages(fs.readFileSync(file, 'utf8'), messages);
    }
  }
  return [...messages.values()];
}

function pullRequest(number) {
  const args = ['pr', 'view', ...(number ? [number] : []), '--json', 'number,baseRefName,headRefOid'];
  return JSON.parse(run('gh', args));
}

/** The PR's AI-cost comments, oldest first: `{ id, body }`. */
function costComments(number) {
  const out = run('gh', [
    'api',
    `repos/{owner}/{repo}/issues/${number}/comments`,
    '--paginate',
    '--jq',
    `.[] | select(.body | contains("${MARKER_PREFIX}")) | {id, body} | @json`,
  ]);
  return out.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

const ghJson = (method, endpoint, body) => run('gh', ['api', '-X', method, endpoint, '--input', '-'], JSON.stringify({ body }));

/** Removes an old AI-cost comment; one already gone (the list endpoint lags behind deletes) is the goal, not an error. */
function deleteComment(id) {
  try {
    run('gh', ['api', '-X', 'DELETE', `repos/{owner}/{repo}/issues/comments/${id}`]);
  } catch (error) {
    if (!String(error.stderr).includes('HTTP 404')) throw error;
    console.log(`Old AI-cost comment ${id} was already deleted.`);
  }
}

function prCommits(base, head) {
  const log = run('git', ['log', '--reverse', `--format=%H${SEP}%ct`, `${base}..${head}`]);
  return log
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [sha, seconds] = line.split(SEP);
      return { sha, committedMs: Number(seconds) * 1000 };
    });
}

/** Usage per model of `commits`, measured from the transcripts. */
function measure(commits, projectsDir) {
  const parentMs = Number(run('git', ['log', '-1', '--format=%ct', `${commits[0].sha}^`]).trim()) * 1000;
  const windows = buildWindows(commits, parentMs);
  const records = readMessages(transcriptDirs(projectsDir), windows[0].startMs);
  const models = {};
  for (const totals of attribute(records, windows, loadPricing()).values()) addModels(models, totals.models);
  return models;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const pr = pullRequest(args.pr);
  const commits = prCommits(`origin/${pr.baseRefName}`, pr.headRefOid);
  if (commits.length === 0) return console.log(`PR #${pr.number} has no commits ahead of ${pr.baseRefName}.`);

  const comments = costComments(pr.number);
  const current = comments.findLast((comment) => parseState(comment.body));
  const state = current ? parseState(current.body) : null;
  // A push adds commits on top: measure only what came after the commit the comment already covers.
  // After a rebase that commit is gone (index -1), so the whole PR is measured again.
  const from = state ? commits.findIndex((commit) => commit.sha === state.lastSha) + 1 : 0;
  const pending = commits.slice(from);
  const stale = comments.filter((comment) => comment !== current);
  if (pending.length === 0 && stale.length === 0) return console.log(`PR #${pr.number}: the AI-cost comment is up to date.`);

  const models = addModels(from > 0 ? state.models : {}, pending.length ? measure(pending, args.projectsDir) : {});
  const body = renderComment({ models, lastSha: commits.at(-1).sha, pricing: loadPricing() });
  if (args.dryRun) return console.log(body);

  if (current) ghJson('PATCH', `repos/{owner}/{repo}/issues/comments/${current.id}`, body);
  else ghJson('POST', `repos/{owner}/{repo}/issues/${pr.number}/comments`, body);
  // Older AI-cost comments (the per-commit ones, or a duplicate) go, so the PR keeps exactly one.
  for (const comment of stale) deleteComment(comment.id);
  console.log(`${current ? 'Updated' : 'Posted'} the AI-cost comment on PR #${pr.number} (${pending.length} new commit${pending.length === 1 ? '' : 's'}, ${stale.length} old comment${stale.length === 1 ? '' : 's'} removed).`);
}

try {
  main();
} catch (error) {
  console.error(`ai-cost-report failed: ${error.stderr?.toString().trim() || error.message}`);
  process.exitCode = 1;
}
