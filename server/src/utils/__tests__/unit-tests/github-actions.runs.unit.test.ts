import { cancelWorkflowRun, dispatchWorkflow, listWorkflowRuns } from '../../github-actions';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

const CFG = { token: 'gh-token', owner: 'duncit', repo: 'duncit-all' };
const HEADERS = { Authorization: 'Bearer gh-token', Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };

const answer = (status: number, body?: unknown) =>
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));

afterEach(() => {
  jest.restoreAllMocks();
});

describe('listWorkflowRuns', () => {
  const since = new Date('2026-12-26T10:00:00.000Z');

  it('reads the dispatched runs since a time, each with its run-name as the title', async () => {
    const fetched = answer(200, {
      workflow_runs: [
        { id: 2, display_title: 'Reel Render abc attempt 1', status: 'completed', conclusion: 'failure', html_url: 'https://github.com/duncit/duncit-all/actions/runs/2' },
        { id: 1 },
      ],
    });
    await expect(listWorkflowRuns(CFG, 'reel-render.yml', since)).resolves.toEqual([
      { id: 2, title: 'Reel Render abc attempt 1', status: 'completed', conclusion: 'failure', url: 'https://github.com/duncit/duncit-all/actions/runs/2' },
      { id: 1, title: '', status: '', conclusion: null, url: '' },
    ]);
    const [url, init] = fetched.mock.calls[0];
    expect(url).toBe(
      'https://api.github.com/repos/duncit/duncit-all/actions/workflows/reel-render.yml/runs?event=workflow_dispatch&per_page=100&created=%3E%3D2026-12-26T10%3A00%3A00.000Z'
    );
    expect(init?.headers).toEqual(HEADERS);
  });

  it('answers no runs for an answer without a list', async () => {
    answer(200, {});
    await expect(listWorkflowRuns(CFG, 'reel-render.yml', since)).resolves.toEqual([]);
  });

  it('refuses with GitHub’s reason, or without one', async () => {
    answer(403, { message: 'Resource not accessible' });
    await expect(listWorkflowRuns(CFG, 'reel-render.yml', since)).rejects.toMatchObject({
      message: 'GitHub refused to list the runs of reel-render.yml (HTTP 403): Resource not accessible',
      extensions: { code: 'BAD_GATEWAY', github_status: 403 },
    });
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<html>', { status: 502 }));
    await expect(listWorkflowRuns(CFG, 'reel-render.yml', since)).rejects.toThrow('(HTTP 502): no reason given');
  });
});

describe('the headers every call carries', () => {
  it('are sent with a dispatch and a cancel too', async () => {
    const dispatched = answer(204);
    await dispatchWorkflow(CFG, 'reel-render.yml', 'staging', { export_id: 'e1' });
    expect(dispatched.mock.calls[0][1]?.headers).toEqual({ ...HEADERS, 'Content-Type': 'application/json' });
    jest.restoreAllMocks();
    const cancelled = answer(202, {});
    await cancelWorkflowRun(CFG, '9');
    expect(cancelled.mock.calls[0][1]?.headers).toEqual(HEADERS);
  });
});
