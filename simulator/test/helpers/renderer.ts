import { writeFile } from 'node:fs/promises';
import { setImmediate as nextTurn } from 'node:timers/promises';
import type { VideoRenderer } from '../../src/render/renderManager.ts';

type Input = Parameters<VideoRenderer['render']>[0];

/** A renderer that waits to be told how it ends. */
export class FakeRenderer implements VideoRenderer {
  readonly inputs: Input[] = [];
  private gate = Promise.withResolvers<void>();
  private running: Promise<void>[] = [];

  render = (input: Input): Promise<void> => {
    this.inputs.push(input);
    const { promise } = this.gate;
    const run = promise.then(() => writeFile(input.out, 'raw video'));
    this.running.push(run);
    return run;
  };

  get latest(): Input {
    const input = this.inputs.at(-1);
    if (!input) throw new Error('Nothing is being rendered');
    return input;
  }

  finish(): void {
    this.gate.resolve();
  }

  fail(error: Error): void {
    this.gate.promise.catch(() => undefined);
    this.gate.reject(error);
  }

  /** The next job waits again. */
  reset(): void {
    this.gate = Promise.withResolvers<void>();
  }

  /** Every render so far has ended, and whoever was waiting for it has heard. */
  async settled(): Promise<void> {
    await Promise.allSettled(this.running.splice(0));
    await nextTurn();
    await nextTurn();
  }
}
