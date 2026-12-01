import http from 'node:http';

/** A pretend speech container: the real client talks to it over HTTP. */

export const KEY = 'k'.repeat(43);

export interface FakeJob {
  id: string;
  options: Record<string, unknown>;
  bytes: number;
  state: string;
  error_code?: string;
  error_message?: string;
}

export interface FakeWhisper {
  url: string;
  key: string;
  jobs: FakeJob[];
  /** Every live piece sent, with the options it came with. */
  pieces: { model: string; bytes: number; options: Record<string, unknown> }[];
  config: Record<string, unknown>;
  calls: string[];
  /** What the next jobs end as. */
  outcome: { state: string; error_code?: string; error_message?: string };
  result: Record<string, unknown>;
  /** Refuse the next submissions with this. */
  refuse: { status: number; code: string; message: string } | null;
  ready: boolean;
  close(): Promise<void>;
}

const segment = (start_ms: number, end_ms: number, text: string) => ({ start_ms, end_ms, text, confidence: 0.9, speaker: null, words: [{ start_ms, end_ms, text, confidence: 0.9 }] });

export const RESULT = {
  model: 'small',
  language: 'hi',
  language_probability: 0.97,
  duration_ms: 4000,
  diarization: '',
  text: 'Namaste ji booking confirm kar dijiye',
  segments: [segment(0, 1500, 'Namaste ji'), segment(2000, 4000, 'booking confirm kar dijiye')],
};

async function body(req: http.IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

const jobPub = (job: FakeJob) => ({ id: job.id, state: job.state, progress: 50, model: 'small', language: 'hi', audio_ms: 4000, queue_ms: 1, processing_ms: 2, error_code: job.error_code ?? '', error_message: job.error_message ?? '' });

export async function startFakeWhisper(): Promise<FakeWhisper> {
  const fake: FakeWhisper = {
    url: '',
    key: KEY,
    jobs: [],
    pieces: [],
    config: { model: 'small', device: 'cpu' },
    calls: [],
    outcome: { state: 'COMPLETED' },
    result: RESULT,
    refuse: null,
    ready: true,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
  const server = http.createServer(async (req, res) => {
    const raw = await body(req);
    const send = (status: number, value: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    const route = `${req.method} ${req.url}`;
    fake.calls.push(route);
    if (req.headers['x-internal-key'] !== fake.key) return send(401, { code: 'UNAUTHORIZED', message: 'wrong key' });
    if (route === 'GET /v1/info') {
      return send(200, { version: '1.0.0', ready: fake.ready, reason: fake.ready ? '' : 'MODEL_NOT_INSTALLED', uptime_seconds: 5, config: fake.config, active_model: 'small', loaded_model: null, diarization: 'NOT_INSTALLED', queue_length: 0, running: 0, deferred: '' });
    }
    if (route === 'PUT /v1/config') {
      fake.config = { ...fake.config, ...(JSON.parse(raw.toString()) as object) };
      return send(200, fake.config);
    }
    if (route === 'POST /v1/keys/rotate') {
      fake.key = (JSON.parse(raw.toString()) as { key: string }).key;
      return send(200, { rotated: true });
    }
    if (route === 'GET /v1/models') return send(200, [{ name: 'small', installed: true, downloading: false, disk_mb: 480, download_mb: 486, ram_mb: 1100, gpu_mb: 1300, can_translate: true, active: true, loaded: false, error: '' }]);
    if (route === 'GET /v1/metrics') {
      return send(200, {
        resources: { cpu_percent: 12, cpu_count: 8, memory_percent: 40, memory_available_mb: 18000, process_memory_mb: 900, disk_free_mb: 1000, disk_percent: 16 },
        gpus: [],
        totals: { completed: 2, failed: 1, cancelled: 0, audio_ms: 120_000, processing_ms: 24_000, queue_ms: 10 },
        real_time_factor: 0.2,
        average_queue_ms: 5,
        average_processing_ms: 12,
        queue_length: 0,
        interactive_queue_length: 0,
        running: 0,
        deferred: '',
        events: [{ at: 1_764_500_000, reason: 'CPU' }],
        uptime_seconds: 9,
      });
    }
    if (req.url?.endsWith('/live')) {
      if (fake.refuse) return send(fake.refuse.status, { code: fake.refuse.code, message: fake.refuse.message });
      const model = req.url.split('/')[3];
      fake.pieces.push({ model, bytes: raw.length, options: JSON.parse(Buffer.from(String(req.headers['x-speech-options']), 'base64').toString()) as Record<string, unknown> });
      return send(200, { model, language: 'hi', language_probability: 0.9, audio_ms: 1000, load_ms: 0, run_ms: 300, segments: [{ start_ms: 0, end_ms: 900, text: 'Namaste ji', confidence: 0.9 }] });
    }
    if (req.url?.startsWith('/v1/models/')) {
      if (req.url.endsWith('/benchmark')) return send(200, { model: 'small', audio_ms: 4000, load_ms: 10, run_ms: 800, real_time_factor: 0.2, memory_mb: 900, text: 'Namaste' });
      if (req.url.includes('medium')) return send(409, { code: 'MODEL_NOT_INSTALLED', message: 'Download the medium model first.' });
      return send(200, { started: true, removed: true });
    }
    if (route === 'POST /v1/jobs') {
      if (fake.refuse) return send(fake.refuse.status, { code: fake.refuse.code, message: fake.refuse.message });
      const options = JSON.parse(Buffer.from(String(req.headers['x-speech-options']), 'base64').toString()) as Record<string, unknown>;
      const job: FakeJob = { id: `w${fake.jobs.length + 1}`, options, bytes: raw.length, ...fake.outcome };
      fake.jobs.push(job);
      return send(202, jobPub(job));
    }
    const job = fake.jobs.find((row) => req.url?.startsWith(`/v1/jobs/${row.id}`));
    if (!job) return send(404, { code: 'JOB_NOT_FOUND', message: 'That job is not known here.' });
    if (req.url?.endsWith('/result')) return send(200, fake.result);
    if (req.method === 'DELETE') job.state = 'CANCELLED';
    return send(200, jobPub(job));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  fake.url = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  return fake;
}
