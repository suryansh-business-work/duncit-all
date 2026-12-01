import { gqlRequest } from '@/services/graphql.client';
import { uploadFile } from '../upload';
import { postWithProgress } from '../upload-progress';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** An upload that says how far it is: the request that reports it, and the one that does not need to. */

interface ProgressEvent {
  lengthComputable: boolean;
  loaded: number;
  total: number;
}

class FakeRequest {
  static last: FakeRequest;
  status = 0;
  responseText = '';
  sent: unknown;
  opened: string[] = [];
  upload: { onprogress?: (event: ProgressEvent) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  constructor() {
    FakeRequest.last = this;
  }
  open(method: string, url: string) {
    this.opened = [method, url];
  }
  send(body: unknown) {
    this.sent = body;
  }
  answer(status: number, text: string) {
    this.status = status;
    this.responseText = text;
    this.onload?.();
  }
}

const realRequest = global.XMLHttpRequest;
const realFetch = global.fetch;

beforeEach(() => {
  global.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest;
});

afterEach(() => {
  global.XMLHttpRequest = realRequest;
  global.fetch = realFetch;
});

describe('postWithProgress', () => {
  it('posts the form, reports whole percents, and answers what the server sent', async () => {
    const onProgress = jest.fn();
    const form = new FormData();
    const sent = postWithProgress('https://api.test/upload', form, onProgress);
    const request = FakeRequest.last;
    expect(request.opened).toEqual(['POST', 'https://api.test/upload']);
    expect(request.sent).toBe(form);
    request.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 3 });
    request.upload.onprogress?.({ lengthComputable: true, loaded: 9, total: 3 });
    // Nothing to work a percentage out of.
    request.upload.onprogress?.({ lengthComputable: false, loaded: 2, total: 0 });
    request.upload.onprogress?.({ lengthComputable: true, loaded: 2, total: 0 });
    expect(onProgress.mock.calls).toEqual([[33], [100]]);
    request.answer(200, '{"url":"https://cdn.test/a.png"}');
    await expect(sent).resolves.toEqual({ url: 'https://cdn.test/a.png' });
  });

  it('is refused with the status, and when the network is gone', async () => {
    const refused = postWithProgress('https://api.test/upload', new FormData(), jest.fn());
    FakeRequest.last.answer(413, 'too large');
    await expect(refused).rejects.toThrow('Upload failed (HTTP 413)');
    const offline = postWithProgress('https://api.test/upload', new FormData(), jest.fn());
    FakeRequest.last.onerror?.();
    await expect(offline).rejects.toThrow('Network error. Check your connection and try again.');
  });

  it('finds no file in an answer that is not JSON', async () => {
    const sent = postWithProgress('https://api.test/upload', new FormData(), jest.fn());
    FakeRequest.last.answer(200, '<html>');
    await expect(sent).resolves.toEqual({});
  });
});

describe('uploadFile', () => {
  const file = { uri: 'file:///a b.png', name: 'a b.png', type: 'image/png' };

  beforeEach(() => {
    (gqlRequest as jest.Mock).mockResolvedValue({
      getImagekitAuth: { uploadUrl: 'https://api.test/upload', ticket: 't/1' },
    });
  });

  it('reports its progress when asked to', async () => {
    const onProgress = jest.fn();
    const sent = uploadFile(file, 'crm/whatsapp', { onProgress });
    await Promise.resolve();
    await Promise.resolve();
    expect(FakeRequest.last.opened[1]).toBe(
      'https://api.test/upload?ticket=t%2F1&fileName=a%20b.png',
    );
    FakeRequest.last.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
    FakeRequest.last.answer(201, '{"url":"https://cdn.test/a.png"}');
    await expect(sent).resolves.toBe('https://cdn.test/a.png');
    expect(onProgress).toHaveBeenCalledWith(50);
  });

  it('refuses an answer without a file', async () => {
    const sent = uploadFile(file, 'crm/whatsapp', { onProgress: jest.fn() });
    await Promise.resolve();
    await Promise.resolve();
    FakeRequest.last.answer(200, '{}');
    await expect(sent).rejects.toThrow('Upload answered without a file URL');
  });

  it('goes out as before when nobody follows it', async () => {
    const fetched = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ url: 'https://cdn.test/a.png' }),
    });
    global.fetch = fetched;
    await expect(uploadFile(file, 'crm/whatsapp')).resolves.toBe('https://cdn.test/a.png');
    fetched.mockResolvedValue({ ok: false, status: 500 });
    await expect(uploadFile(file, 'crm/whatsapp')).rejects.toThrow('Upload failed (HTTP 500)');
  });
});
