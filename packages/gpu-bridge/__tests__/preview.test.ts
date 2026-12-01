import { describe, expect, it } from 'vitest';
import { MAX_PREVIEW_BYTES, previewFrame } from '../src/preview.js';
import { RUN, jpeg, previewMessage } from './fakes/comfy.js';

describe('a preview frame', () => {
  it('is read from both messages ComfyUI sends', () => {
    expect(previewFrame(previewMessage(jpeg(500)), RUN)).toEqual(jpeg(500));
    expect(previewFrame(previewMessage(jpeg(500), 'metadata'), RUN)).toEqual(jpeg(500));
  });

  it('is taken up to what the server takes, and not a byte more', () => {
    expect(previewFrame(previewMessage(jpeg(MAX_PREVIEW_BYTES)), RUN)).toHaveLength(MAX_PREVIEW_BYTES);
    expect(previewFrame(previewMessage(jpeg(MAX_PREVIEW_BYTES + 1)), RUN)).toBeNull();
  });

  it('of another run is not this one’s', () => {
    expect(previewFrame(previewMessage(jpeg(), 'metadata', '11111111-2222-4333-8444-555555555555'), RUN)).toBeNull();
  });

  it('is nothing when the message is a PNG, another kind, cut short, or not what it says', () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(100)]);
    expect(previewFrame(previewMessage(png, 'plain', RUN, 2), RUN)).toBeNull();
    expect(previewFrame(previewMessage(png), RUN)).toBeNull();
    expect(previewFrame(Buffer.alloc(5), RUN)).toBeNull();
    const text = Buffer.alloc(20);
    text.writeUInt32BE(3, 0);
    expect(previewFrame(text, RUN)).toBeNull();
    const long = Buffer.alloc(20);
    long.writeUInt32BE(4, 0);
    long.writeUInt32BE(9999, 4);
    expect(previewFrame(long, RUN)).toBeNull();
    const broken = Buffer.concat([Buffer.from([0, 0, 0, 4, 0, 0, 0, 4]), Buffer.from('nope'), jpeg()]);
    expect(previewFrame(broken, RUN)).toBeNull();
  });
});
