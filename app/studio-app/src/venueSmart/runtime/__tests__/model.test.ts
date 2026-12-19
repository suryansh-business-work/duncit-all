import { decodeDetections, DEFAULT_DECODE_CONFIG } from '@duncit/venue-vision';

import { detectFrame } from '../model/detectFrame';
import { isSupportedModel, MODEL_INPUT_BYTES, MODEL_INPUT_SIZE } from '../model/modelSpec';
import { asRawOutputs, readDetectorOutputs } from '../model/outputs';
import { pictureToModelInput } from '../model/preprocess';
import { readFrame, type FrameJob } from '../model/readFrame';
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

/** A 320x320 picture whose pixel at x, y is what `at` says, in the byte order of `format`. */
function rawPicture(format: string, at: (x: number, y: number) => [number, number, number]) {
  const bytes = new Uint8Array(MODEL_INPUT_SIZE * MODEL_INPUT_SIZE * 4);
  for (let y = 0; y < MODEL_INPUT_SIZE; y++)
    for (let x = 0; x < MODEL_INPUT_SIZE; x++) {
      const [r, g, b] = at(x, y);
      // The fourth byte is full, so a pixel is a negative 32-bit word, as a real one is.
      const pixel = format.startsWith('B') ? [b, g, r, 255] : [r, g, b, 255];
      bytes.set(pixel, (y * MODEL_INPUT_SIZE + x) * 4);
    }
  return {
    buffer: bytes.buffer,
    width: MODEL_INPUT_SIZE,
    height: MODEL_INPUT_SIZE,
    pixelFormat: format,
  };
}

describe('preprocessing', () => {
  // Every pixel differs from its neighbours, with values on both sides of 128.
  const pattern = (x: number, y: number): [number, number, number] => [
    (x * 7 + y) % 256,
    (x + y * 5 + 130) % 256,
    (x * 3 + y * 11 + 60) % 256,
  ];

  it.each(['RGBA', 'RGBX', 'BGRA', 'BGRX'])(
    'hands the model every pixel of a %s picture as red, green, blue',
    (format) => {
      const input = pictureToModelInput(rawPicture(format, pattern));
      const expected = new Uint8Array(MODEL_INPUT_BYTES);
      for (let i = 0; i < MODEL_INPUT_SIZE * MODEL_INPUT_SIZE; i++)
        expected.set(pattern(i % MODEL_INPUT_SIZE, Math.floor(i / MODEL_INPUT_SIZE)), i * 3);
      expect(input?.byteLength).toBe(MODEL_INPUT_BYTES);
      expect(Buffer.from(input ?? new ArrayBuffer(0)).equals(Buffer.from(expected))).toBe(true);
    },
  );

  it('refuses another size or byte order', () => {
    const full = rawPicture('RGBA', pattern);
    expect(pictureToModelInput({ ...full, width: 640 })).toBeNull();
    expect(pictureToModelInput({ ...full, height: 240 })).toBeNull();
    expect(pictureToModelInput({ ...full, pixelFormat: 'RGB' })).toBeNull();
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

/** A camera picture in native memory: it remembers what was asked of it. */
function nativeImage(format = 'RGBA') {
  const small = {
    resize: jest.fn(),
    toRawPixelData: jest.fn(() => rawPicture(format, () => [128, 64, 200])),
    toEncodedImageData: jest.fn(),
    dispose: jest.fn(),
  };
  return {
    small,
    resize: jest.fn(() => small),
    toRawPixelData: jest.fn(),
    toEncodedImageData: jest.fn(() => ({ buffer: new Uint8Array([1, 2, 3]).buffer })),
    dispose: jest.fn(),
  };
}

describe('one picture through the detector', () => {
  it('lets the phone resize it natively, runs the model on it and frees the small one', () => {
    const runSync = jest.fn((inputs: ArrayBuffer[]) => {
      expect(Array.from(new Uint8Array(inputs[0] ?? new ArrayBuffer(0)).slice(0, 3))).toEqual([
        128, 64, 200,
      ]);
      return doorFrameBuffers();
    });
    const image = nativeImage();
    expect(detectFrame(image, { runSync })?.count).toBe(25);
    expect(image.resize).toHaveBeenCalledWith(320, 320);
    expect(image.small.dispose).toHaveBeenCalledTimes(1);
    // The caller still needs the picture (for the live view).
    expect(image.dispose).not.toHaveBeenCalled();
  });

  it('answers nothing for a picture it cannot read or a model that answers something else', () => {
    const runSync = jest.fn(() => [new Float32Array(4).buffer]);
    expect(detectFrame(nativeImage('RGB'), { runSync })).toBeNull();
    expect(runSync).not.toHaveBeenCalled();
    expect(detectFrame(nativeImage('BGRA'), { runSync })).toBeNull();
    expect(runSync).toHaveBeenCalledTimes(1);
  });
});

describe('one camera frame', () => {
  const FRAME = { id: 'frame' };
  const shared = (first: number) => {
    let value = first;
    return { getDirty: () => value, setBlocking: (next: number) => (value = next) };
  };
  const setUp = (over: Partial<FrameJob> = {}) => {
    const image = nativeImage();
    const converter = { convertFrameToImage: jest.fn(() => image) };
    const job: FrameJob = {
      model: { runSync: jest.fn(() => doorFrameBuffers()) },
      fps: 10,
      clock: shared(0),
      tap: { wanted: shared(0), last: shared(0) },
      onPicture: jest.fn(),
      onDetections: jest.fn(),
      ...over,
    };
    return { image, converter, job };
  };

  it('goes through the model, with its time and cost, while nobody watches', () => {
    const { image, converter, job } = setUp();
    const times = [1000, 1012];
    readFrame(FRAME, converter, job, () => times.shift() ?? Number.NaN);
    expect(converter.convertFrameToImage).toHaveBeenCalledWith(FRAME);
    expect(job.onDetections).toHaveBeenCalledWith(expect.objectContaining({ count: 25 }), 1000, 12);
    expect(job.onPicture).not.toHaveBeenCalled();
    expect(job.clock.getDirty()).toBe(1000);
    expect(image.dispose).toHaveBeenCalledTimes(1);
  });

  it('is turned into a picture once for both the model and whoever watches', () => {
    const { image, converter, job } = setUp({ tap: { wanted: shared(8), last: shared(0) } });
    readFrame(FRAME, converter, job, () => 1000);
    expect(converter.convertFrameToImage).toHaveBeenCalledTimes(1);
    expect(image.toEncodedImageData).toHaveBeenCalledWith('jpg', 55);
    const [jpeg] = jest.mocked(job.onPicture).mock.calls[0] ?? [];
    expect(Array.from(new Uint8Array(jpeg ?? new ArrayBuffer(0)))).toEqual([1, 2, 3]);
    expect(job.onDetections).toHaveBeenCalledTimes(1);
    expect(job.tap.last.getDirty()).toBe(1000);
  });

  it('can be watched while the model still loads, at the rate asked for', () => {
    const { converter, job } = setUp({
      model: undefined,
      tap: { wanted: shared(2), last: shared(1000) },
    });
    readFrame(FRAME, converter, job, () => 1400);
    expect(converter.convertFrameToImage).not.toHaveBeenCalled();
    // 500 ms apart, less the camera's own jitter.
    readFrame(FRAME, converter, job, () => 1486);
    expect(job.onPicture).toHaveBeenCalledTimes(1);
    expect(job.onDetections).not.toHaveBeenCalled();
  });

  it('is left alone when it comes sooner than the model needs one and nobody watches', () => {
    const { converter, job } = setUp({ clock: shared(1000) });
    readFrame(FRAME, converter, job, () => 1050);
    expect(converter.convertFrameToImage).not.toHaveBeenCalled();
    expect(job.clock.getDirty()).toBe(1000);
  });

  it('says nothing for a model that answers something else', () => {
    const { converter, job } = setUp({ model: { runSync: () => [] } });
    readFrame(FRAME, converter, job, () => 1000);
    expect(job.onDetections).not.toHaveBeenCalled();
  });

  it('frees the picture even when the model breaks on it', () => {
    const { image, converter, job } = setUp({
      model: {
        runSync: () => {
          throw new Error('input size mismatch');
        },
      },
    });
    expect(() => readFrame(FRAME, converter, job, () => 1000)).toThrow('input size mismatch');
    expect(image.dispose).toHaveBeenCalledTimes(1);
  });
});

describe('the bundled model asset', () => {
  it('is the Metro asset of the .tflite file', () => {
    const { MODEL_ASSET } =
      jest.requireActual<typeof import('../model/modelAsset')>('../model/modelAsset');
    expect(MODEL_ASSET).toBe(42);
  });
});
