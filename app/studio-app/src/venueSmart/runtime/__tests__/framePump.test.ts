import { MODEL_INPUT_BYTES } from '../model/modelSpec';
import type { DetectorOutputs } from '../model/outputs';
import { createFramePump, type PumpParts, type PumpStream } from '../network/framePump';

const OUTPUTS: DetectorOutputs = {
  boxes: [0.1, 0.2, 0.5, 0.6],
  classes: [0],
  scores: [0.9],
  count: 1,
};

/** A clock that moves by hand, the model taking `modelMs` per run, and frames waiting per camera. */
function rig(modelMs = 30) {
  let now = 1_000;
  const fresh = new Map<string, number>();
  const read = jest.fn((id: string, into: Uint8Array) => {
    const at = fresh.get(id) ?? 0;
    fresh.delete(id);
    if (at > 0) into.fill(at % 251);
    return at;
  });
  const run = jest.fn((input: Uint8Array<ArrayBuffer>) => {
    now += modelMs;
    return input.length === MODEL_INPUT_BYTES ? OUTPUTS : null;
  });
  const parts: PumpParts = { read, run, now: () => now };
  return {
    pump: createFramePump(parts),
    read,
    run,
    frame: (id: string, at: number) => fresh.set(id, at),
    advance: (ms: number) => {
      now += ms;
    },
  };
}

const streamOf = (id: string, fps = 10): PumpStream & { deliver: jest.Mock } => ({
  id,
  fps: () => fps,
  deliver: jest.fn(),
});

describe('createFramePump', () => {
  it('does nothing with no camera or no new frame', () => {
    const { pump, read, run } = rig();
    expect(pump.tick()).toBe(false);
    pump.add(streamOf('a'));
    expect(pump.tick()).toBe(false);
    expect(read).toHaveBeenCalledWith('a', expect.any(Uint8Array));
    expect(run).not.toHaveBeenCalled();
  });

  it('runs a new frame through the model and hands its numbers, time and cost to the camera', () => {
    const { pump, run, frame } = rig(30);
    const door = streamOf('a');
    pump.add(door);
    frame('a', 5_000);
    expect(pump.tick()).toBe(true);
    const input = run.mock.calls[0]?.[0];
    expect(input).toHaveLength(MODEL_INPUT_BYTES);
    expect(input?.[0]).toBe(5_000 % 251);
    expect(door.deliver).toHaveBeenCalledWith(OUTPUTS, 5_000, 30);
  });

  it('takes turns between cameras, so a busy one never starves another', () => {
    const { pump, frame, advance } = rig(10);
    const a = streamOf('a');
    const b = streamOf('b');
    pump.add(a);
    pump.add(b);
    const order: string[] = [];
    a.deliver.mockImplementation(() => order.push('a'));
    b.deliver.mockImplementation(() => order.push('b'));
    for (let turn = 0; turn < 4; turn++) {
      frame('a', 10 + turn);
      frame('b', 20 + turn);
      advance(200);
      pump.tick();
    }
    expect(order).toEqual(['a', 'b', 'a', 'b']);
    // Both share the model: each frame costs a turn round the two of them.
    expect(a.deliver).toHaveBeenCalledWith(OUTPUTS, 10, 20);
  });

  it('runs a camera no faster than its rate, and skips to one that is due', () => {
    const { pump, frame, advance, run } = rig(0);
    const slow = streamOf('slow', 5);
    const fast = streamOf('fast', 15);
    pump.add(slow);
    pump.add(fast);
    frame('slow', 1);
    pump.tick();
    expect(slow.deliver).toHaveBeenCalledTimes(1);
    advance(100);
    frame('slow', 2);
    frame('fast', 3);
    pump.tick();
    expect(fast.deliver).toHaveBeenCalledWith(OUTPUTS, 3, 0);
    advance(70);
    frame('fast', 4);
    pump.tick();
    // It is the 5 fps camera's turn, but 170 ms after its last frame it is not due: the 15 fps one goes.
    expect(fast.deliver).toHaveBeenLastCalledWith(OUTPUTS, 4, 0);
    expect(slow.deliver).toHaveBeenCalledTimes(1);
    advance(30);
    pump.tick();
    expect(slow.deliver).toHaveBeenLastCalledWith(OUTPUTS, 2, 0);
    expect(run).toHaveBeenCalledTimes(4);
  });

  it('drops a frame whose outputs are not the detector’s, without counting it', () => {
    const { pump, frame, run } = rig();
    run.mockReturnValueOnce(null);
    const door = streamOf('a');
    pump.add(door);
    frame('a', 7);
    expect(pump.tick()).toBe(true);
    expect(door.deliver).not.toHaveBeenCalled();
  });

  it('forgets a removed camera, and a camera added again replaces its old turn', () => {
    const { pump, frame, advance, read } = rig(0);
    const first = streamOf('a');
    const again = streamOf('a');
    pump.add(first);
    pump.add(again);
    frame('a', 9);
    pump.tick();
    expect(first.deliver).not.toHaveBeenCalled();
    expect(again.deliver).toHaveBeenCalledTimes(1);
    pump.remove('a');
    read.mockClear();
    advance(500);
    frame('a', 10);
    expect(pump.tick()).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });
});
