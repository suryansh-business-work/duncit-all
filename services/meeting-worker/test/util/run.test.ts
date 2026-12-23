import { describe, expect, it } from 'vitest';
import { WorkerError } from '../../src/errors.ts';
import { runTool } from '../../src/util/run.ts';
import { fakeSpawn } from '../helpers/process.ts';

describe('runTool', () => {
  it('passes the arguments as an array, with no shell, and answers what the tool printed', async () => {
    const tools = fakeSpawn();
    const running = runTool('pactl', ['load-module', 'x'], 1_000, tools.spawn);
    await tools.latest().end(0, '42\n');
    await expect(running).resolves.toBe('42\n');
    expect(tools.starts()[0]).toEqual(['pactl', ['load-module', 'x'], { stdio: ['ignore', 'pipe', 'pipe'] }]);
  });

  it('fails with the exit code and the end of stderr', async () => {
    const tools = fakeSpawn();
    const running = runTool('pactl', [], 1_000, tools.spawn);
    await tools.latest().end(1, '', 'Failure: Module initialization failed');
    await expect(running).rejects.toMatchObject({ code: 'TOOL_FAILED', status: 500, message: 'pactl exited with 1: Failure: Module initialization failed' });
  });

  it('kills a tool that does not finish in time', async () => {
    const tools = fakeSpawn();
    const running = runTool('pactl', [], 10, tools.spawn);
    const child = tools.latest();
    await new Promise((resolve) => {
      setTimeout(resolve, 30);
    });
    expect(child.kill).toHaveBeenCalledWith('SIGKILL');
    await child.end(null);
    await expect(running).rejects.toMatchObject({ code: 'TOOL_FAILED' });
  });

  it('says so when the tool is not installed (a real spawn)', async () => {
    const error = await runTool('/nonexistent/meeting-worker-tool', [], 1_000).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(WorkerError);
    expect(error).toMatchObject({ code: 'TOOL_MISSING', status: 500 });
  });
});
