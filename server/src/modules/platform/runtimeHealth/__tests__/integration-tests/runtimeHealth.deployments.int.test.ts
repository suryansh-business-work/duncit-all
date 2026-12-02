import { RuntimeDeploymentModel } from '../../runtimeDeployment.model';
import { latestDeployment, recentDeployments, recordDeployment } from '../../runtimeHealth.deployments';
import type { DeploymentReport } from '../../runtimeHealth.validation';

const report = (over: Partial<DeploymentReport> = {}): DeploymentReport => ({
  run_id: '9001',
  release: 'f3aac70ec',
  services: ['server', 'mweb'],
  status: 'STARTED',
  ...over,
});

describe('recordDeployment', () => {
  it('files a new run under this server’s own environment, open until it finishes', async () => {
    const view = await recordDeployment(report({ run_url: 'https://github.com/o/r/actions/runs/9001' }));
    expect(view).toMatchObject({
      environment: 'localhost',
      release: 'f3aac70ec',
      services: ['server', 'mweb'],
      status: 'STARTED',
      smokePassed: null,
      smokeSummary: null,
      rolledBack: false,
      finishedAt: null,
      runUrl: 'https://github.com/o/r/actions/runs/9001',
    });
    expect(new Date(view.startedAt).getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('updates the same row on every report for the run, keeping its start and closing it on a final status', async () => {
    const started = await recordDeployment(report({ notes: 'first try' }));
    const healthy = await recordDeployment(
      report({ status: 'HEALTHY', smoke_passed: true, smoke_summary: '12/12 checks', services: ['server', 'server', 'mweb'] }),
    );
    expect(healthy.id).toBe(started.id);
    expect(healthy.startedAt).toBe(started.startedAt);
    expect(healthy).toMatchObject({ status: 'HEALTHY', smokePassed: true, smokeSummary: '12/12 checks', services: ['server', 'mweb'] });
    expect(healthy.finishedAt).not.toBeNull();
    // A replayed report changes nothing and adds nothing.
    await recordDeployment(report({ status: 'HEALTHY', smoke_passed: true, smoke_summary: '12/12 checks' }));
    expect(await RuntimeDeploymentModel.countDocuments()).toBe(1);
    const stored = await RuntimeDeploymentModel.findOne().lean();
    expect(stored?.notes).toBe('first try');
    expect(stored?.run_url).toBeUndefined();
  });

  it('marks a rollback as rolled back, and a reported rollback flag on a failure too', async () => {
    expect((await recordDeployment(report({ status: 'ROLLED_BACK' }))).rolledBack).toBe(true);
    expect((await recordDeployment(report({ run_id: '9002', status: 'FAILED', rolled_back: true }))).rolledBack).toBe(true);
    expect((await recordDeployment(report({ run_id: '9003', status: 'FAILED' }))).rolledBack).toBe(false);
  });

  it('reopens a finished run when it is re-run (STARTED again)', async () => {
    await recordDeployment(report({ status: 'FAILED', smoke_passed: false }));
    const rerun = await recordDeployment(report({ status: 'STARTED' }));
    expect(rerun).toMatchObject({ status: 'STARTED', finishedAt: null, smokePassed: null });
  });

  it('retries once as an update when a racing report won the insert', async () => {
    const won = await recordDeployment(report());
    const duplicate = Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });
    const spy = jest.spyOn(RuntimeDeploymentModel, 'findOneAndUpdate').mockImplementationOnce(() => {
      throw duplicate;
    });
    const view = await recordDeployment(report({ status: 'HEALTHY' }));
    expect(spy).toHaveBeenCalledTimes(2);
    expect(view).toMatchObject({ id: won.id, status: 'HEALTHY' });
    spy.mockRestore();
  });

  it('passes on any other database failure', async () => {
    const spy = jest.spyOn(RuntimeDeploymentModel, 'findOneAndUpdate').mockImplementationOnce(() => {
      throw new Error('not primary');
    });
    await expect(recordDeployment(report())).rejects.toThrow('not primary');
    spy.mockRestore();
  });
});

describe('latestDeployment / recentDeployments', () => {
  it('is null with nothing recorded', async () => {
    await expect(latestDeployment()).resolves.toBeNull();
    await expect(recentDeployments()).resolves.toEqual([]);
  });

  it('reads newest first, only this environment, up to the limit', async () => {
    await RuntimeDeploymentModel.create([
      { environment: 'localhost', release: 'aaaaaaa', run_id: '1', status: 'HEALTHY', started_at: new Date('2026-12-01T10:00:00Z') },
      { environment: 'localhost', release: 'bbbbbbb', run_id: '2', status: 'FAILED', started_at: new Date('2026-12-02T10:00:00Z') },
      { environment: 'production', release: 'ccccccc', run_id: '3', status: 'HEALTHY', started_at: new Date('2026-12-03T10:00:00Z') },
    ]);
    expect(await latestDeployment()).toEqual({
      run_id: '2',
      release: 'bbbbbbb',
      services: [],
      status: 'FAILED',
      smoke_passed: null,
      smoke_summary: null,
      rolled_back: false,
      run_url: null,
      started_at: '2026-12-02T10:00:00.000Z',
      finished_at: null,
    });
    expect((await recentDeployments()).map((d) => d.release)).toEqual(['bbbbbbb', 'aaaaaaa']);
    expect(await recentDeployments(1)).toHaveLength(1);
  });

  it('gives the gate the smoke result, link and finish time of a finished run', async () => {
    await recordDeployment(
      report({ status: 'HEALTHY', smoke_passed: true, smoke_summary: '12/12', run_url: 'https://github.com/o/r/actions/runs/9001' }),
    );
    expect(await latestDeployment()).toMatchObject({
      run_id: '9001',
      status: 'HEALTHY',
      smoke_passed: true,
      smoke_summary: '12/12',
      run_url: 'https://github.com/o/r/actions/runs/9001',
      services: ['server', 'mweb'],
      finished_at: expect.any(String),
    });
  });
});
