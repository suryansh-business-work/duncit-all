import { uploadRecordingBatch, uploadReplayChunk } from '../clickstream/upload';

jest.mock('@/constants/config', () => ({ config: { apiUrl: 'https://server.duncit.com' } }));
jest.mock('@/services/graphql.client', () => ({
  clientHeaders: jest.fn(async () => ({
    Authorization: 'Bearer t',
    'x-duid': 'd1',
    'x-consent': 'analytics',
  })),
}));
jest.mock('@/services/clickstream/gate', () => ({ CLICKSTREAM_PLATFORM: 'android' }));
jest.mock('@/utils/app-version', () => ({ appVersion: () => '1.87.0' }));

const fetchMock = jest.fn();
globalThis.fetch = fetchMock as unknown as typeof fetch;

const answer = (body: unknown, ok = true) => ({ ok, json: async () => body });
const sentBody = () =>
  JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body)) as Record<string, unknown>;

beforeEach(() => fetchMock.mockReset());

describe('uploadReplayChunk', () => {
  const chunk = {
    session_id: 's1',
    seq: 2,
    kind: 'UI_STATE' as const,
    screen: 'Home',
    started_at: '2026-12-02T10:00:00.000Z',
    ended_at: '2026-12-02T10:00:10.000Z',
    event_count: 1,
    events: [{ t: 1, screen: 'Home', components: [] }],
  };

  it('posts the chunk with the GraphQL client’s headers and the events as JSON text', async () => {
    fetchMock.mockResolvedValueOnce(answer({ stored: true, reason: null }));
    await expect(uploadReplayChunk(chunk)).resolves.toEqual({ stored: true, reason: null });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://server.duncit.com/clickstream/replay',
      expect.objectContaining({ method: 'POST' }),
    );
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).toEqual({
      'content-type': 'application/json',
      Authorization: 'Bearer t',
      'x-duid': 'd1',
      'x-consent': 'analytics',
    });
    expect(sentBody()).toEqual({
      session_id: 's1',
      seq: 2,
      kind: 'UI_STATE',
      platform: 'android',
      app_version: '1.87.0',
      screen: 'Home',
      started_at: chunk.started_at,
      ended_at: chunk.ended_at,
      event_count: 1,
      data: JSON.stringify(chunk.events),
    });
  });

  it('answers a passing failure the replay buffer retries when the server is not reached', async () => {
    fetchMock.mockResolvedValueOnce(answer({}, false));
    await expect(uploadReplayChunk(chunk)).resolves.toEqual({ stored: false, reason: 'NETWORK' });
  });
});

describe('uploadRecordingBatch', () => {
  const batch = {
    recording_key: 'recording-1',
    session_id: 's1',
    screen: 'PodDetails',
    seq: 0,
    fps: 2,
    width: 200,
    height: 400,
    started_at: '2026-12-02T10:00:00.000Z',
    final: false,
    frames: [{ t_ms: 0, data_b64: 'JPEGDATA00' }],
  };

  it('posts the frames as a sampled recording and returns the server’s answer', async () => {
    fetchMock.mockResolvedValueOnce(answer({ stored: true, stop: true, reason: null }));
    await expect(uploadRecordingBatch(batch)).resolves.toEqual({
      stored: true,
      stop: true,
      reason: null,
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://server.duncit.com/clickstream/recording');
    expect(sentBody()).toEqual({
      ...batch,
      platform: 'android',
      app_version: '1.87.0',
      trigger: 'SAMPLED',
    });
  });

  it('answers null when the batch is refused at the door', async () => {
    fetchMock.mockResolvedValueOnce(answer({ error: 'INVALID' }, false));
    await expect(uploadRecordingBatch(batch)).resolves.toBeNull();
  });
});
