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
import { runToolCall, type CallSession } from '../../execute/pipeline';
import { GATEWAY_ENDPOINT, MAX_BASE64_FILE_CHARS, META_REASON } from '../../mcp.constants';
import { createMcpServer } from '../../server/mcp.server';
import { uploadFileTool, UPLOAD_TOOL_NAME } from '../../tools/uploads/upload-file.tool';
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
  it('is listed on the gateway itself and on Uploads, Admin and Tech, and nowhere else', () => {
    for (const endpoint of [GATEWAY_ENDPOINT, 'uploads', 'admin', 'tech']) expect(isListedOn(uploadFileTool, endpoint)).toBe(true);
    for (const endpoint of ['marketing', 'app', 'finance']) expect(isListedOn(uploadFileTool, endpoint)).toBe(false);
  });

  it('tells ChatGPT which parameter takes a file from the conversation', async () => {
    const server = createMcpServer(session()) as unknown as {
      _requestHandlers: Map<string, (request: unknown, extra: unknown) => Promise<{ tools: Array<{ name: string; _meta?: unknown }> }>>;
    };
    const list = server._requestHandlers.get('tools/list');
    if (!list) throw new Error('no tools/list handler');
    const { tools } = await list({ method: 'tools/list', params: {} }, {});
    expect(tools.find((tool) => tool.name === UPLOAD_TOOL_NAME)?._meta).toEqual({ 'openai/fileParams': ['file'] });
    expect(tools.filter((tool) => tool._meta)).toHaveLength(1);
    const file = (uploadFileTool.inputSchema.properties?.file ?? {}) as { type?: string; required?: string[]; properties?: object };
    expect(file).toMatchObject({ type: 'object', required: ['download_url'] });
    expect(Object.keys(file.properties ?? {})).toEqual(expect.arrayContaining(['download_url', 'file_id']));
  });

  it('is a write: refused on a read-only connection', async () => {
    const { outcome } = await call({ file_base64: PNG, file_name: 'a.png' }, { scopes: READ_ONLY });
    expect(outcome.error?.code).toBe('READ_ONLY_CONNECTION');
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('the four ways in', () => {
  it('sends base64 to the API as the person, with the chosen store, and answers with the record', async () => {
    execute.mockResolvedValue({ data: { uploadFileContent: STORED } });
    const { outcome } = await call({ file_base64: PNG, file_name: 'a.png', storage: 'VPS', visibility: 'PUBLIC', folder: 'posters', description: 'Poster' });
    expect(outcome).toEqual({ ok: true, data: STORED });
    expect(sent().text).toContain('uploadFileContent');
    expect(sent().variables).toMatchObject({ file_base64: PNG, file_name: 'a.png', storage: 'VPS', visibility: 'PUBLIC', folder: 'posters', description: 'Poster' });
    for (const field of ['file_id', 'public_url', 'storage', 'file_name', 'mime_type', 'size_bytes', 'folder', 'created_at']) {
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

  it('gives a one-time link when asked, saying what to do with it', async () => {
    const link = { upload_id: 'u1', upload_url: 'https://server.duncit.com/upload?ticket=x', expires_at: 'x', max_bytes: 1, curl_example: 'curl' };
    execute.mockResolvedValue({ data: { createUploadLink: link } });
    const { outcome } = await call({ signed_url: true, file_name: 'a.mp4', storage: 'VPS' });
    expect(outcome.data).toMatchObject({ link, next: expect.stringContaining('uploads_upload_session') });
    expect(outcome.data).not.toHaveProperty('public_url');
  });
});

describe('what it refuses', () => {
  it.each([
    ['no source', {}, /exactly one of file, file_url, file_base64, signed_url\. You passed none/],
    ['two sources', { file_base64: PNG, file_url: 'https://a.test/a.png' }, /You passed file_url and file_base64/],
    ['a sandbox path', { file_url: '/mnt/data/logo.png' }, /\/mnt\/data/],
    ['an http link', { file_url: 'http://example.com/a.png' }, /must be an https link/],
    ['a sandbox path as the file', { file: { download_url: 'sandbox:/mnt/data/a.png' } }, /file must be an https link/],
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

  it('passes the API’s own refusal on, with its code', async () => {
    const refusal = new GraphQLError('storage: ImageKit takes files up to 20 MB.', { extensions: { code: 'BAD_USER_INPUT' } });
    execute.mockResolvedValue({ data: null, errors: [refusal.toJSON()] });
    const { outcome } = await call({ file_base64: PNG, file_name: 'a.png', storage: 'IMAGEKIT' });
    expect(outcome.error).toMatchObject({ code: 'BAD_USER_INPUT', message: expect.stringContaining('ImageKit takes files up to 20 MB.') });
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ tool: UPLOAD_TOOL_NAME, status: 'INVALID' }));
  });
});
