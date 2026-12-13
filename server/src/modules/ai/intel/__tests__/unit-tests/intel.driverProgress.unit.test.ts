/**
 * How far each source's sync is, driver by driver: what one unit of work is,
 * what is shown while it is read, and what happens when the total is unknown.
 * Only the network and the index are replaced.
 */
import { gzipSync } from 'node:zlib';
import { getCatalog } from '@microservices/mcp/catalog/catalog';
import { githubDriver } from '../../connectors/github/github.connector';
import { gmailDriver } from '../../connectors/gmail/gmail.connector';
import type { SyncContext } from '../../connectors/intel.driver';
import { mcpDriver } from '../../connectors/mcp/mcp.connector';
import { slackDriver } from '../../connectors/slack/slack.connector';
import { SyncProgress, type ProgressState } from '../../sync/intelSync.progress';

jest.mock('@microservices/mcp/catalog/catalog', () => ({ getCatalog: jest.fn(() => ({ tools: [] })) }));
jest.mock('../../connectors/intelConnector.model', () => ({ IntelConnectorModel: { updateOne: jest.fn().mockResolvedValue({}) } }));
jest.mock('../../connectors/mcp/mcp.client', () => ({
  McpSession: class {
    initialize = () => Promise.resolve();
    listTools = () => Promise.resolve([{ name: 'pods_list', annotations: { readOnlyHint: true } }]);
  },
}));
jest.mock('../../settings/intelSettings.service', () => ({ intelSettingsService: { get: () => Promise.resolve({ security: { mcp_allowed_hosts: [] } }) } }));

type Json = Record<string, unknown> | unknown[];
const fetchMock = jest.fn();
const json = (body: Json, status = 200) => new Response(JSON.stringify(body), { status });

function context(over: { kind: string; config?: Record<string, unknown>; mode?: 'FULL' | 'INCREMENTAL'; cursor?: Record<string, unknown>; stopAfter?: number; entry?: Record<string, string> }) {
  const seen: ProgressState[] = [];
  const emitted: string[] = [];
  const removed: string[] = [];
  const logged: string[] = [];
  const progress = new SyncProgress((s) => seen.push(s));
  const ctx = {
    connector: { _id: 'c1', name: 'Source', kind: over.kind, environment: 'BOTH', env_entry_id: 'e1', config: over.config ?? {}, tools: [] },
    entry: { id: 'e1', name: 'Entry', config: over.entry ?? {} },
    mode: over.mode ?? 'FULL',
    settings: {},
    runId: 'r1',
    scope: 'SHARED',
    cursor: over.cursor ?? {},
    stats: { seen: 0, indexed: 0, unchanged: 0, failed: 0, deleted: 0 },
    progress: progress.slice(0, 1),
    unchanged: jest.fn(),
    log: (line: string) => logged.push(line),
    remove: (id: string) => {
      removed.push(id);
      return Promise.resolve();
    },
    emit: (doc: { external_id: string }) => {
      emitted.push(doc.external_id);
      return Promise.resolve(emitted.length < (over.stopAfter ?? Infinity));
    },
  } as unknown as SyncContext;
  return { ctx, seen, emitted, removed, logged, progress, items: () => [...new Set(seen.map((s) => s.item))] };
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe('Slack', () => {
  const config = { channels: [{ id: 'C1', name: 'general' }, { id: 'C2', name: 'ops' }], include_threads: true, index_attachments: true, history_days: 30 };
  const entry = { bot_token: 'xoxb-test' };
  const answer = (url: string): Json => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith('auth.test')) return { ok: true, url: 'https://duncit.slack.com/' };
    if (pathname.endsWith('users.info')) return { ok: true, user: { real_name: 'Asha' } };
    if (pathname.endsWith('conversations.replies')) return { ok: true, messages: [{ ts: '1764500000.000100', user: 'U1', text: 'Root' }, { ts: '1764500001.000100', user: 'U1', text: 'Reply', thread_ts: '1764500000.000100' }] };
    const messages = searchParams.get('channel') === 'C1' ? [{ ts: '1764500000.000100', user: 'U1', text: 'Root', reply_count: 1 }, { ts: '1764500100.000100', user: 'U1', text: 'Plain', files: [{ name: 'plan.pdf', preview: 'p' }] }] : [];
    return { ok: true, messages };
  };

  it('is not set up until a channel is chosen', () => {
    expect(slackDriver.setup({ config: { channels: [] }, env_entry_id: 'e1' })).toMatch(/No channel is chosen yet/);
    expect(slackDriver.setup({ config: {}, env_entry_id: 'e1' })).toMatch(/Settings › Slack Connector/);
    expect(slackDriver.setup({ config, env_entry_id: 'e1' })).toBe('');
  });

  it('moves channel by channel and, inside one, message by message', async () => {
    fetchMock.mockImplementation((url: string) => Promise.resolve(json(answer(url))));
    const run = context({ kind: 'SLACK', config, entry });
    await slackDriver.sync(run.ctx);
    expect(run.seen.map((s) => [s.percent, s.item])).toEqual([[0, '#general'], [25, '#general'], [50, '#ops']]);
    expect(run.emitted).toEqual(['C1:thread:1764500000.000100', 'C1:day:2025-11-30']);
    expect((run.ctx.cursor.channels as Record<string, string>).C1).toBe('1764500100.000100');
    expect(run.logged).toEqual(['#general: 2 message(s) read', '#ops: 0 message(s) read']);
  });

  it('stops where the run was stopped, without remembering the channel as read', async () => {
    fetchMock.mockImplementation((url: string) => Promise.resolve(json(answer(url))));
    const run = context({ kind: 'SLACK', config, entry, stopAfter: 1 });
    await slackDriver.sync(run.ctx);
    expect(run.emitted).toHaveLength(1);
    expect(run.ctx.cursor.channels).toBeUndefined();
  });
});

describe('Gmail', () => {
  const entry = { client_id: 'id', client_secret: 'secret', refresh_token: 'refresh' };
  const body = Buffer.from('Hello').toString('base64url');
  const pages: Record<string, Json> = { '': { threads: [{ id: 't1' }, { id: 't2' }], nextPageToken: 'p2' }, p2: { threads: [{ id: 't3' }] } };
  const answer = (url: string): Json => {
    if (url.startsWith('https://oauth2')) return { access_token: 'at' };
    const u = new URL(url);
    if (u.pathname.endsWith('/threads')) return pages[u.searchParams.get('pageToken') ?? ''];
    return { messages: [{ id: 'm', internalDate: '1764500000000', payload: { mimeType: 'text/plain', headers: [{ name: 'Subject', value: 'Invoice from Asha' }], body: { data: body } } }] };
  };

  it('lists every matching thread first, so the percentage is of a known total, and never shows a subject', async () => {
    fetchMock.mockImplementation((url: string) => Promise.resolve(json(answer(url))));
    const run = context({ kind: 'GMAIL', entry });
    await gmailDriver.sync(run.ctx);
    expect(run.emitted).toEqual(['t1', 't2', 't3']);
    expect(run.seen.map((s) => [s.percent, s.item])).toEqual([[0, '1 / 3'], [33, '2 / 3'], [66, '3 / 3']]);
    expect(run.items().join()).not.toContain('Invoice');
    expect(run.logged[0]).toMatch(/^3 thread\(s\) read for "in:inbox after:\d+"$/);
    expect(gmailDriver.setup({ config: {}, env_entry_id: 'oauth' })).toBe('');
  });

  it('reads no more threads than the connector allows, and stops listing once it has them', async () => {
    fetchMock.mockImplementation((url: string) => Promise.resolve(json(answer(url))));
    const run = context({ kind: 'GMAIL', entry, config: { max_threads: 2 } });
    await gmailDriver.sync(run.ctx);
    expect(run.emitted).toEqual(['t1', 't2']);
    expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('pageToken'))).toHaveLength(0);
  });

  it('keeps the old position when it was stopped, so the next run reads the rest', async () => {
    fetchMock.mockImplementation((url: string) => Promise.resolve(json(answer(url))));
    const run = context({ kind: 'GMAIL', entry, mode: 'INCREMENTAL', cursor: { after: 5 }, stopAfter: 1 });
    await gmailDriver.sync(run.ctx);
    expect(run.ctx.cursor.after).toBe(5);
  });
});

const BLOCK = 512;
function tarball(files: Record<string, string>): Buffer {
  const parts: Buffer[] = [];
  for (const [path, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const header = Buffer.alloc(BLOCK);
    header.write(`duncit-app-sha/${path}`, 0);
    header.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    header.write('0', 156);
    const padded = Buffer.alloc(Math.ceil(data.length / BLOCK) * BLOCK);
    data.copy(padded);
    parts.push(header, padded);
  }
  return gzipSync(Buffer.concat([...parts, Buffer.alloc(BLOCK * 2)]));
}

describe('GitHub', () => {
  const repo = { owner: 'duncit', repo: 'app', branch: 'staging', code: true, docs: true, issues: true, prs: true, commits: true };
  const entry = { token: 'ghp' };
  const files = { 'a.ts': 'const a = 1;', 'b.md': '# B', 'c.ts': 'const c = 1;', 'd.ts': 'const d = 1;' };
  const tree = Object.keys(files).map((path) => ({ path, type: 'blob', size: 10 }));
  let treeAnswer: () => Response;
  const answer = (url: string): Response => {
    const { pathname } = new URL(url);
    if (pathname.includes('/tarball/')) return new Response(new Uint8Array(tarball(files)));
    if (pathname.includes('/git/trees/')) return treeAnswer();
    if (pathname.endsWith('/issues')) return json([{ number: 1, title: 'Bug', state: 'open', html_url: 'u', updated_at: '2026-11-01T00:00:00Z' }, { number: 2, title: 'PR', state: 'open', html_url: 'u', updated_at: '2026-11-01T00:00:00Z', pull_request: {} }]);
    if (pathname.endsWith('/commits')) return json([{ sha: 'abc', html_url: 'u', commit: { message: 'First', author: { name: 'A', date: '2026-11-01T00:00:00Z' } } }]);
    if (pathname.includes('/compare/')) return json({ files: [{ filename: 'a.ts', status: 'modified' }, { filename: 'gone.ts', status: 'removed' }, { filename: 'new.ts', status: 'renamed', previous_filename: 'old.ts' }, { filename: 'logo.png', status: 'added' }] });
    if (pathname.includes('/contents/')) return json({ content: Buffer.from('const a = 2;').toString('base64'), size: 12 });
    return json({ sha: 'head' });
  };
  beforeEach(() => {
    treeAnswer = () => json({ tree: [...tree, { path: 'src', type: 'tree' }, { path: 'huge.ts', type: 'blob', size: 9_000_000 }] });
    fetchMock.mockImplementation((url: string) => Promise.resolve(answer(String(url))));
  });

  it('counts the files first, then shows each one read out of that total; issues and commits are the last fifth', async () => {
    const run = context({ kind: 'GITHUB', config: { repos: [repo] }, entry });
    await githubDriver.sync(run.ctx);
    expect(run.seen.map((s) => [s.percent, s.item])).toEqual([
      [0, 'duncit/app'],
      [20, 'duncit/app · 1 / 4'],
      [40, 'duncit/app · 2 / 4'],
      [60, 'duncit/app · 3 / 4'],
      [80, 'duncit/app · 4 / 4'],
      [80, 'duncit/app'],
      [90, 'duncit/app'],
    ]);
    expect(run.emitted).toEqual(['duncit/app:a.ts', 'duncit/app:b.md', 'duncit/app:c.ts', 'duncit/app:d.ts', 'duncit/app:issue:1', 'duncit/app:pr:2', 'duncit/app:commit:abc']);
    expect(run.ctx.cursor.shas).toEqual({ 'duncit/app': 'head' });
    expect(githubDriver.setup({ config: {}, env_entry_id: 'e1' })).toBe('');
  });

  it.each([
    ['the repository is too large to list', () => json({ truncated: true, tree: [] })],
    ['GitHub refuses the list', () => json({ message: 'Not Found' }, 404)],
    ['the list is empty', () => json({})],
  ])('shows how many files it read, without inventing a percentage, when %s', async (_why, reply) => {
    treeAnswer = reply;
    const run = context({ kind: 'GITHUB', config: { repos: [{ ...repo, issues: false, prs: false, commits: false }] }, entry });
    await githubDriver.sync(run.ctx);
    expect(run.emitted).toHaveLength(4);
    expect(run.seen.map((s) => [s.percent, s.item])).toEqual([[0, 'duncit/app'], [0, 'duncit/app · 1'], [0, 'duncit/app · 2'], [0, 'duncit/app · 3'], [0, 'duncit/app · 4']]);
  });

  it('follows the changed files of an incremental sync, and drops what was deleted or renamed', async () => {
    const run = context({ kind: 'GITHUB', config: { repos: [{ ...repo, issues: false, prs: false, commits: false }] }, entry, mode: 'INCREMENTAL', cursor: { shas: { 'duncit/app': 'base' } } });
    await githubDriver.sync(run.ctx);
    expect(run.seen.map((s) => [s.percent, s.item])).toEqual([[0, 'duncit/app'], [0, 'duncit/app · 1 / 4'], [20, 'duncit/app · 2 / 4'], [40, 'duncit/app · 3 / 4'], [60, 'duncit/app · 4 / 4']]);
    expect(run.removed).toEqual(['duncit/app:gone.ts', 'duncit/app:old.ts']);
    expect(run.emitted).toEqual(['duncit/app:a.ts', 'duncit/app:new.ts']);
  });

  it('reads no file when nothing was pushed, and gives every repository its share', async () => {
    const quiet = { ...repo, issues: false, prs: false, commits: false };
    const run = context({ kind: 'GITHUB', config: { repos: [quiet, { ...quiet, repo: 'web' }] }, entry, mode: 'INCREMENTAL', cursor: { shas: { 'duncit/app': 'head', 'duncit/web': 'head' } } });
    await githubDriver.sync(run.ctx);
    expect(run.seen.map((s) => [s.percent, s.item])).toEqual([[0, 'duncit/app'], [50, 'duncit/web']]);
    expect(run.emitted).toEqual([]);
    expect(run.logged).toContain('duncit/app@staging: 0 file(s) read');
  });

  it('stops reading files once the run is stopped', async () => {
    const run = context({ kind: 'GITHUB', config: { repos: [{ ...repo, issues: false, prs: false, commits: false }] }, entry, stopAfter: 2 });
    await githubDriver.sync(run.ctx);
    expect(run.emitted).toHaveLength(2);
  });

  it('fails the run, instead of crashing the server, when the download times out half way', async () => {
    // What AbortSignal.timeout does to a body still arriving: the stream errors with a TimeoutError.
    const timedOut = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    const whole = tarball(files);
    const halfTarball = () =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new Uint8Array(whole.subarray(0, whole.length >> 1)));
            setTimeout(() => controller.error(timedOut), 5);
          },
        }),
      );
    fetchMock.mockImplementation((url: string) => Promise.resolve(String(url).includes('/tarball/') ? halfTarball() : answer(String(url))));
    const run = context({ kind: 'GITHUB', config: { repos: [{ ...repo, issues: false, prs: false, commits: false }] }, entry });
    await expect(githubDriver.sync(run.ctx)).rejects.toBe(timedOut);
    // The repository is not marked read, so the next run reads it again.
    expect(run.ctx.cursor.shas).toBeUndefined();
    expect(run.logged).toEqual([]);
  });
});

describe('MCP', () => {
  it('shows the server it is asking, then its tools', async () => {
    const run = context({ kind: 'MCP' });
    await mcpDriver.sync(run.ctx);
    expect(run.seen.map((s) => [s.percent, s.item])).toEqual([[10, 'Source']]);
    expect(run.logged).toEqual(['Discovered 1 tool(s): 1 read']);
    expect(mcpDriver.setup({ config: {}, env_entry_id: 'e1' })).toBe('');
  });

  it('has nothing to read for Duncit MCP: its tools are offered live', async () => {
    const run = context({ kind: 'MCP' });
    (run.ctx.entry as { id: string }).id = 'duncit';
    await mcpDriver.sync(run.ctx);
    expect(run.seen).toEqual([]);
    expect(getCatalog).toHaveBeenCalled();
  });
});
