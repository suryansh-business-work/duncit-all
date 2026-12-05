jest.mock('@utils/execute-as-user', () => ({ executeAsUser: jest.fn() }));
jest.mock('../../usage/usage.recorder', () => ({ recordToolCall: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

/**
 * uploads_upload_file through the real pipeline: the file rides in the call, so
 * a client that cannot reach the internet can still upload.
 */
import { GraphQLError, print, type DocumentNode } from 'graphql';
import { executeAsUser } from '@utils/execute-as-user';
import { isListedOn } from '../../catalog/visibility';
import { CALL_TOOL_NAME, runToolCall, type CallSession } from '../../execute/pipeline';
import { HAND_OVER_FILE, UPLOAD_TOOL_NAME } from '../../execute/upload-link';
import { GATEWAY_ENDPOINT, MAX_BASE64_FILE_CHARS, META_REASON } from '../../mcp.constants';
import { createMcpServer } from '../../server/mcp.server';
import { uploadFileTool } from '../../tools/uploads/upload-file.tool';
import { recordToolCall } from '../../usage/usage.recorder';
import { buildFixtureCatalog, caller, PUBLIC_URL, READ_ONLY, READ_WRITE, settings, SUPER_ADMIN } from './fixtures';

const execute = executeAsUser as jest.Mock;
const record = recordToolCall as jest.Mock;
const PNG = Buffer.from('a picture').toString('base64');
const REASON = { [META_REASON]: 'The user asked to upload it.' };
const STORED = { id: 'f1', file_id: 'vps:a.png', public_url: 'https://server.duncit.com/media/a.png', storage: 'VPS' };

const session = (over: Partial<CallSession> = {}): CallSession => ({
  caller: caller(SUPER_ADMIN),
  endpoint: GATEWAY_ENDPOINT,
  scopes: READ_WRITE,
  connection: { id: 'c1', clientName: 'ChatGPT' },
  publicUrl: PUBLIC_URL,
  catalog: buildFixtureCatalog(),
  settings: settings(),
  meta: { ip: null, userAgent: null },
  ...over,
});
const CLAUDE: Partial<CallSession> = { connection: { id: 'c2', clientName: 'Claude' } };
const call = (args: Record<string, unknown>, over: Partial<CallSession> = {}) => runToolCall(session(over), UPLOAD_TOOL_NAME, { ...REASON, ...args });
const sent = () => {
  const { document, variables } = execute.mock.calls[0][1] as { document: DocumentNode; variables: Record<string, unknown> };
  return { text: print(document), variables };
};

beforeEach(() => {
  execute.mockReset();
  record.mockClear();
});

describe('where it is offered', () => {
  it('is listed on the gateway itself and on Uploads, Admin, Tech and Marketing (social post pictures), and nowhere else', () => {
    for (const endpoint of [GATEWAY_ENDPOINT, 'uploads', 'admin', 'tech', 'marketing']) expect(isListedOn(uploadFileTool, endpoint)).toBe(true);
    for (const endpoint of ['app', 'partners', 'finance']) expect(isListedOn(uploadFileTool, endpoint)).toBe(false);
  });

  it('tells ChatGPT which parameter takes a file from the conversation, and what to show while it runs', async () => {
    const server = createMcpServer(session()) as unknown as {
      _requestHandlers: Map<string, (request: unknown, extra: unknown) => Promise<{ tools: Array<{ name: string; _meta?: unknown }> }>>;
    };
    const list = server._requestHandlers.get('tools/list');
    if (!list) throw new Error('no tools/list handler');
    const { tools } = await list({ method: 'tools/list', params: {} }, {});
    expect(tools.find((tool) => tool.name === UPLOAD_TOOL_NAME)?._meta).toEqual({
      'openai/fileParams': ['file'],
      'openai/toolInvocation/invoking': 'Uploading file...',
      'openai/toolInvocation/invoked': 'File uploaded',
    });
    expect(tools.filter((tool) => tool._meta)).toHaveLength(1);
  });

  it('declares the file exactly as OpenAI requires, or ChatGPT would not treat it as one', () => {
    const file = (uploadFileTool.inputSchema.properties?.file ?? {}) as { type?: string; required?: string[]; properties?: object };
    expect(file.type).toBe('object');
    expect(Object.keys(file.properties ?? {}).sort()).toEqual(['download_url', 'file_id', 'file_name', 'mime_type']);
    expect([...(file.required ?? [])].sort()).toEqual(['download_url', 'file_id']);
    expect(uploadFileTool.inputSchema.required).not.toContain('file');
  });

  it('sends an attachment as file and a sandbox file as its bytes, and never points at a link', () => {
    const { file, file_base64: bytes, signed_url: link } = uploadFileTool.inputSchema.properties as Record<string, { description?: string }>;
    expect(file.description).toMatch(/^A file the user attached in this chat/);
    expect(file.description).toMatch(/Not for a file made in your own sandbox \(a \/mnt\/data\/… path\).*send it as file_base64/);
    expect(file.description).not.toMatch(/never/i);
    expect(bytes.description).toMatch(/the way to send a file made in your own sandbox.*never shrunk or re-encoded/);
    expect(link.description).toMatch(/^Deprecated, and refused in ChatGPT/);
    expect(uploadFileTool.description).toMatch(/file_base64, the bytes, for a file made in your own sandbox \(in ChatGPT a \/mnt\/data\/… path, which is never handed over as file\)/);
    expect(uploadFileTool.description).toContain('exactly as sent (never resized or recompressed)');
    expect(uploadFileTool.description).not.toContain('signed_url');
  });

  it('is a write: refused on a read-only connection', async () => {
    const { outcome } = await call({ file_base64: PNG, file_name: 'a.png' }, { scopes: READ_ONLY });
    expect(outcome.error?.code).toBe('READ_ONLY_CONNECTION');
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('the ways in', () => {
  it('sends base64 to the API as the person, with the chosen store, and answers with the record', async () => {
    execute.mockResolvedValue({ data: { uploadFileContent: STORED } });
    const { outcome } = await call({ file_base64: PNG, file_name: 'a.png', storage: 'VPS', visibility: 'PUBLIC', folder: 'posters', description: 'Poster' });
    expect(outcome).toEqual({ ok: true, data: STORED });
    expect(sent().text).toContain('uploadFileContent');
    expect(sent().variables).toMatchObject({ file_base64: PNG, file_name: 'a.png', storage: 'VPS', visibility: 'PUBLIC', folder: 'posters', description: 'Poster' });
    for (const field of ['file_id', 'public_url', 'storage', 'file_name', 'mime_type', 'size_bytes', 'width', 'height', 'checksum_sha256', 'folder', 'created_at']) {
      expect(sent().text).toContain(field);
    }
  });

  it('has the server download a file ChatGPT passed', async () => {
    execute.mockResolvedValue({ data: { importUploadFromUrl: STORED } });
    const { outcome } = await call({
      file: { download_url: 'https://files.oaiusercontent.com/file-1?sig=x', file_id: 'file-1', file_name: 'generated.png', mime_type: 'image/png', extra: 1 },
    });
    expect(outcome.ok).toBe(true);
    expect(sent().text).toContain('importUploadFromUrl');
    expect(sent().variables).toMatchObject({ url: 'https://files.oaiusercontent.com/file-1?sig=x', file_name: 'generated.png', storage: 'AUTO' });
  });

  it('has the server download a public link', async () => {
    execute.mockResolvedValue({ data: { importUploadFromUrl: STORED } });
    await call({ file_url: 'https://example.com/a.png', file_name: 'b.png', storage: 'IMAGEKIT' });
    expect(sent().variables).toMatchObject({ url: 'https://example.com/a.png', file_name: 'b.png', storage: 'IMAGEKIT' });
  });

  it('still gives a client that can reach the internet a one-time link, saying what to do with it', async () => {
    const link = { upload_id: 'u1', upload_url: 'https://server.duncit.com/upload?ticket=x', expires_at: 'x', max_bytes: 1, curl_example: 'curl' };
    execute.mockResolvedValue({ data: { createUploadLink: link } });
    const { outcome } = await call({ signed_url: true, file_name: 'a.mp4', storage: 'VPS' }, CLAUDE);
    expect(outcome.data).toMatchObject({ link, next: expect.stringContaining('uploads_upload_session') });
    expect(outcome.data).not.toHaveProperty('public_url');
  });
});

describe('what it refuses', () => {
  it.each([
    ['no source', {}, /exactly one of file, file_url, file_base64\. You passed none/],
    ['two sources', { file_base64: PNG, file_url: 'https://a.test/a.png' }, /You passed file_url and file_base64/],
    ['a sandbox path', { file_url: '/mnt/data/logo.png' }, /\/mnt\/data/],
    ['an http link', { file_url: 'http://example.com/a.png' }, /must be an https link/],
    ['a sandbox path as the file', { file: { download_url: 'sandbox:/mnt/data/a.png', file_id: 'file-1' } }, /file must be an https link/],
    ['a path in place of the file', { file: '/mnt/data/a.png' }, /the file did not come through.*not through mcp_call_tool.*attach it in this chat/],
    ['a file with no link', { file: { file_id: 'file-1' } }, /file\.download_url: the file did not come through/],
    ['a link written by hand as the file', { file: { download_url: 'https://a.test/a.png' } }, /file\.file_id: .*goes in file_url/],
    ['base64 with no name', { file_base64: PNG }, /file_name is required/],
    ['a store that does not exist', { file_base64: PNG, file_name: 'a.png', storage: 'S3' }, /storage/],
    ['text that is not base64', { file_base64: 'hello world!', file_name: 'a.png' }, /must be the file as base64/],
    ['more than one call carries', { file_base64: 'A'.repeat(MAX_BASE64_FILE_CHARS + 4), file_name: 'a.png' }, /uploads_start_chunked_upload/],
  ])('%s', async (_what, args, message) => {
    const { outcome } = await call(args);
    expect(outcome.ok).toBe(false);
    expect(outcome.error?.message).toMatch(message);
    expect(execute).not.toHaveBeenCalled();
  });

  it('refuses ChatGPT a link it could never use, makes none, and says how the file travels', async () => {
    const { outcome } = await call({ signed_url: true, file_name: 'duncit-city-discovery.jpg', mime_type: 'image/jpeg', storage: 'VPS' });
    expect(outcome.ok).toBe(false);
    expect(outcome.error?.code).toBe('INVALID_ARGUMENTS');
    expect(outcome.error?.message).toContain(HAND_OVER_FILE);
    expect(execute).not.toHaveBeenCalled();
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ tool: UPLOAD_TOOL_NAME, status: 'INVALID' }));
  });

  it('gives ChatGPT the same answers through mcp_call_tool', async () => {
    const through = (args: Record<string, unknown>) =>
      runToolCall(session(), CALL_TOOL_NAME, { name: UPLOAD_TOOL_NAME, arguments: { ...REASON, ...args } });
    for (const args of [{ signed_url: true }, { file: '/mnt/data/a.png' }]) {
      const { outcome } = await through(args);
      expect(outcome.error?.message).toContain(HAND_OVER_FILE);
    }
    expect(execute).not.toHaveBeenCalled();
  });

  it('passes the API’s own refusal on, with its code', async () => {
    const refusal = new GraphQLError('storage: ImageKit takes files up to 20 MB.', { extensions: { code: 'BAD_USER_INPUT' } });
    execute.mockResolvedValue({ data: null, errors: [refusal.toJSON()] });
    const { outcome } = await call({ file_base64: PNG, file_name: 'a.png', storage: 'IMAGEKIT' });
    expect(outcome.error).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringContaining('ImageKit takes files up to 20 MB.') });
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ tool: UPLOAD_TOOL_NAME, status: 'INVALID' }));
  });
});
