import { decodeDetections, DEFAULT_DECODE_CONFIG } from '@duncit/venue-vision';

import { detectFrame, type FrameLike } from '../model/detectFrame';
import { isSupportedModel, MODEL_INPUT_BYTES, MODEL_INPUT_SIZE } from '../model/modelSpec';
import { asRawOutputs, readDetectorOutputs } from '../model/outputs';
import { isRgbLayout, pictureToModelInput, type RgbPicture } from '../model/preprocess';
import { DOOR_FRAME, doorFrameBuffers } from '../__fixtures__/doorFrame';

jest.mock('../model/efficientdet_lite0.tflite', () => 42);

const TENSOR_IN = { dataType: 'uint8', shape: [1, 320, 320, 3] };
const FLOAT = (shape: number[]) => ({ dataType: 'float32', shape });
const OUTPUTS = [FLOAT([1, 25, 4]), FLOAT([1, 25]), FLOAT([1, 25]), FLOAT([1])];

describe('the model check', () => {
  it('accepts the TF Hub EfficientDet-Lite0 export: one 320x320 RGB byte input, four float outputs', () => {
    expect(MODEL_INPUT_BYTES).toBe(320 * 320 * 3);
    expect(isSupportedModel({ inputs: [TENSOR_IN], outputs: OUTPUTS })).toBe(true);
  });

  it('refuses a float input, another size, two inputs, no input or raw anchor outputs', () => {
    expect(
      isSupportedModel({ inputs: [{ ...TENSOR_IN, dataType: 'float32' }], outputs: OUTPUTS }),
    ).toBe(false);
    expect(
      isSupportedModel({ inputs: [{ ...TENSOR_IN, shape: [1, 384, 384, 3] }], outputs: OUTPUTS }),
    ).toBe(false);
    expect(
      isSupportedModel({ inputs: [{ ...TENSOR_IN, shape: [1, 320, 320] }], outputs: OUTPUTS }),
    ).toBe(false);
    expect(isSupportedModel({ inputs: [TENSOR_IN, TENSOR_IN], outputs: OUTPUTS })).toBe(false);
    expect(isSupportedModel({ inputs: [], outputs: OUTPUTS })).toBe(false);
    expect(
      isSupportedModel({
        inputs: [TENSOR_IN],
        outputs: [FLOAT([1, 19206, 4]), FLOAT([1, 19206, 90])],
      }),
    ).toBe(false);
    expect(
      isSupportedModel({
        inputs: [TENSOR_IN],
        outputs: [...OUTPUTS.slice(0, 3), { dataType: 'int32', shape: [1] }],
      }),
    ).toBe(false);
  });
});

describe('preprocessing', () => {
  it('knows the three CPU layouts and nothing else', () => {
    expect(isRgbLayout('rgb-bgra-8-bit')).toBe(true);
    expect(isRgbLayout('rgb-rgba-8-bit')).toBe(true);
    expect(isRgbLayout('rgb-rgb-8-bit')).toBe(true);
    expect(isRgbLayout('yuv-420-8-bit-video')).toBe(false);
  });

  // A 4x2 picture: left half red, right half blue, rows padded to 20 bytes.
  const picture = (layout: RgbPicture['layout']): RgbPicture => {
    const size = layout === 'rgb-rgb-8-bit' ? 3 : 4;
    const bytesPerRow = 20;
    const pixels = new Uint8Array(bytesPerRow * 2);
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 4; x++) {
        const [r, g, b] = x < 2 ? [200, 10, 20] : [5, 15, 250];
        const p = y * bytesPerRow + x * size;
        if (layout === 'rgb-bgra-8-bit') pixels.set([b, g, r, 255], p);
        else if (layout === 'rgb-rgba-8-bit') pixels.set([r, g, b, 255], p);
        else pixels.set([r, g, b], p);
      }
    return { pixels, width: 4, height: 2, bytesPerRow, layout };
  };

  it.each(['rgb-bgra-8-bit', 'rgb-rgba-8-bit', 'rgb-rgb-8-bit'] as const)(
    'stretches a %s picture to RGB in the right channel order',
    (layout) => {
      const out = pictureToModelInput(picture(layout), 4);
      expect(out).toHaveLength(4 * 4 * 3);
      // Row 0: two red pixels then two blue ones; the last row samples the picture's last row.
      expect(Array.from(out.slice(0, 12))).toEqual([
        200, 10, 20, 200, 10, 20, 5, 15, 250, 5, 15, 250,
      ]);
      expect(Array.from(out.slice(36, 48))).toEqual([
        200, 10, 20, 200, 10, 20, 5, 15, 250, 5, 15, 250,
      ]);
    },
  );

  it('fills the 320x320 model input by default and writes into a given buffer', () => {
    const into = new Uint8Array(MODEL_INPUT_BYTES);
    const out = pictureToModelInput(picture('rgb-rgba-8-bit'), MODEL_INPUT_SIZE, into);
    expect(out).toBe(into);
    expect(pictureToModelInput(picture('rgb-rgba-8-bit'))).toHaveLength(MODEL_INPUT_BYTES);
  });

  it('reads a short buffer as black instead of failing', () => {
    const full = picture('rgb-rgb-8-bit');
    const out = pictureToModelInput({ ...full, pixels: full.pixels.slice(0, 4) }, 2);
    // Only the red of the first sampled pixel is in the buffer; everything past its end reads 0.
    expect(Array.from(out)).toEqual([200, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('reading the outputs', () => {
  it('reads the real door frame in interpreter order and decodes its people', () => {
    const outputs = readDetectorOutputs(doorFrameBuffers());
    expect(outputs).not.toBeNull();
    expect(outputs?.count).toBe(25);
    expect(outputs?.classes).toEqual(DOOR_FRAME.classes);
    expect(outputs?.scores[0]).toBeCloseTo(0.73828125, 6);
    const people = decodeDetections(asRawOutputs(outputs!), DEFAULT_DECODE_CONFIG);
    // The three people walking through the plaza lead, best first.
    expect(people.length).toBeGreaterThanOrEqual(3);
    expect(people[0]?.score).toBeCloseTo(0.738, 3);
    expect(people[0]?.box.x1).toBeCloseTo(0.6107, 4);
    expect(people[0]?.box.y1).toBeCloseTo(0.4094, 4);
    expect(people.every((person) => person.box.x2 <= 1)).toBe(true);
  });

  it('finds classes and scores whatever order the export lists them in', () => {
    const [boxes, classes, scores, count] = doorFrameBuffers();
    const swapped = readDetectorOutputs([count!, scores!, boxes!, classes!]);
    expect(swapped?.classes).toEqual(DOOR_FRAME.classes);
    expect(swapped?.scores[1]).toBeCloseTo(0.70703125, 6);
  });

  it('reads an empty frame (all zeros) as no one, either way round', () => {
    const zeros = (n: number) => new Float32Array(n).buffer;
    const outputs = readDetectorOutputs([
      zeros(100),
      zeros(25),
      zeros(25),
      new Float32Array([0]).buffer,
    ]);
    expect(outputs?.count).toBe(0);
    expect(decodeDetections(asRawOutputs(outputs!), DEFAULT_DECODE_CONFIG)).toEqual([]);
  });

  it('skips outputs that are not the post-processed detector', () => {
    const f = (values: number[]) => new Float32Array(values).buffer;
    expect(readDetectorOutputs(doorFrameBuffers().slice(0, 3))).toBeNull();
    // No one-value count tensor.
    expect(readDetectorOutputs([f([0, 0, 0, 0]), f([1, 2]), f([0.1, 0.2]), f([3, 4])])).toBeNull();
    // Two tensors of the longest length: no single box tensor.
    expect(readDetectorOutputs([f([0, 0, 0, 0]), f([0, 0, 0, 0]), f([0.5]), f([1])])).toBeNull();
    // The longest is not four per row.
    expect(readDetectorOutputs([f([0, 0, 0]), f([1]), f([0.5]), f([1])])).toBeNull();
  });
});

describe('one frame through the detector', () => {
  const frame = (pixelFormat: string): FrameLike => ({
    width: 2,
    height: 2,
    bytesPerRow: 8,
    pixelFormat,
    getPixelBuffer: () => new Uint8Array(16).fill(128).buffer,
  });
  const clockAt = (last: number) => {
    let value = last;
    return {
      getDirty: () => value,
      setBlocking: (next: number) => (value = next),
      read: () => value,
    };
  };

  it('runs the model on a 320x320 input and answers its outputs, time and cost', () => {
    const runSync = jest.fn((inputs: ArrayBuffer[]) => {
      expect(inputs[0]?.byteLength).toBe(MODEL_INPUT_BYTES);
      expect(new Uint8Array(inputs[0] ?? new ArrayBuffer(0))[0]).toBe(128);
      return doorFrameBuffers();
    });
    const clock = clockAt(0);
    const times = [1000, 1012];
    const result = detectFrame(
      frame('rgb-rgba-8-bit'),
      { runSync },
      clock,
      10,
      () => times.shift() ?? Number.NaN,
    );
    expect(result?.at).toBe(1000);
    expect(result?.ms).toBe(12);
    expect(result?.outputs.count).toBe(25);
    expect(clock.read()).toBe(1000);
  });

  it('skips a frame sooner than the rate allows, without touching the model or the clock', () => {
    const runSync = jest.fn();
    const clock = clockAt(1000);
    expect(detectFrame(frame('rgb-rgba-8-bit'), { runSync }, clock, 10, () => 1050)).toBeNull();
    expect(runSync).not.toHaveBeenCalled();
    expect(clock.read()).toBe(1000);
  });

  it('skips a frame in a layout it cannot read, and a model that answers something else', () => {
    const clock = clockAt(0);
    expect(
      detectFrame(frame('yuv-420-8-bit-video'), { runSync: jest.fn() }, clock, 5, () => 900),
    ).toBeNull();
    expect(clock.read()).toBe(0);
    const odd = { runSync: () => [new Float32Array(4).buffer] };
    expect(detectFrame(frame('rgb-bgra-8-bit'), odd, clock, 5, () => 900)).toBeNull();
  });
});

describe('the bundled model asset', () => {
  it('is the Metro asset of the .tflite file', () => {
    const { MODEL_ASSET } =
      jest.requireActual<typeof import('../model/modelAsset')>('../model/modelAsset');
    expect(MODEL_ASSET).toBe(42);
  });
});
