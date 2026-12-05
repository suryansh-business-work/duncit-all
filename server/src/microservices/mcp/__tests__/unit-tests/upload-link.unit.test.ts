jest.mock('@utils/execute-as-user', () => ({ executeAsUser: jest.fn() }));
jest.mock('../../usage/usage.recorder', () => ({ recordToolCall: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

/** An upload link is refused to the one client that can never use it, whichever tool it asks. */
import { z } from 'zod';
import { runToolCall } from '../../execute/pipeline';
import { assertLinkUsable, HAND_OVER_FILE, UPLOAD_LINK_TOOL_NAME, UPLOAD_TOOL_NAME } from '../../execute/upload-link';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT, META_REASON } from '../../mcp.constants';
import { defineTool } from '../../tools/define';
import { recordToolCall } from '../../usage/usage.recorder';
import { buildFixtureCatalog, caller, PUBLIC_URL, READ_WRITE, settings, SUPER_ADMIN } from './fixtures';

const record = recordToolCall as jest.Mock;

describe('assertLinkUsable', () => {
  it.each([
    [UPLOAD_LINK_TOOL_NAME, {}],
    [UPLOAD_TOOL_NAME, { signed_url: true }],
  ])('refuses ChatGPT %s %j, and says what to do instead', (tool, args) => {
    for (const client of ['ChatGPT', 'chatgpt', 'ChatGPT Desktop']) {
      expect(() => assertLinkUsable(tool, args, client)).toThrow(ToolInputError);
      expect(() => assertLinkUsable(tool, args, client)).toThrow(HAND_OVER_FILE);
    }
  });

  it.each(['Claude', 'Claude Code (duncit)', 'Codex', 'Ask Duncit', 'MCP client', ''])('leaves %j its link', (client) => {
    expect(() => assertLinkUsable(UPLOAD_LINK_TOOL_NAME, {}, client)).not.toThrow();
    expect(() => assertLinkUsable(UPLOAD_TOOL_NAME, { signed_url: true }, client)).not.toThrow();
  });

  it('leaves every other upload and every other tool to ChatGPT', () => {
    expect(() => assertLinkUsable(UPLOAD_TOOL_NAME, { file_base64: 'QUJD', file_name: 'a.png' }, 'ChatGPT')).not.toThrow();
    expect(() => assertLinkUsable('uploads_start_chunked_upload', { total_chunks: 1 }, 'ChatGPT')).not.toThrow();
    expect(() => assertLinkUsable('marketing_create_scheduled_social_post', { signed_url: true }, 'ChatGPT')).not.toThrow();
  });
});

describe('the answer ChatGPT gets', () => {
  it('sends an attachment as file, a sandbox file as its unchanged bytes, then the person attaching it, and never a record without it', () => {
    expect(HAND_OVER_FILE).toMatch(
      /^A file the user attached in this chat: call uploads_upload_file itself, not through mcp_call_tool, with file set to that attachment.*A file made in your own sandbox \(a path such as \/mnt\/data\/poster\.png.*send them as file_base64 with file_name, unchanged \(never shrink or re-encode it first\).*uploads_start_chunked_upload.*ask the user to save the file and attach it in this chat.*Upload page of the Uploads console.*Do not save a post/
    );
  });
});

describe('uploads_create_upload_link through the pipeline', () => {
  const ran = jest.fn().mockResolvedValue({ upload_url: 'https://server.duncit.com/upload?ticket=x' });
  const link = defineTool({
    name: UPLOAD_LINK_TOOL_NAME,
    title: 'Create upload link',
    description: '[Uploads · Writes data] A one-time link.',
    category: 'uploads',
    risk: 'WRITE',
    listedOn: ['*'],
    schema: z.object({ folder: z.string().optional() }).strict(),
    run: () => ran(),
  });
  const callAs = (clientName: string) =>
    runToolCall(
      {
        caller: caller(SUPER_ADMIN),
        endpoint: GATEWAY_ENDPOINT,
        scopes: READ_WRITE,
        connection: { id: 'c1', clientName },
        publicUrl: PUBLIC_URL,
        catalog: buildFixtureCatalog([link]),
        settings: settings(),
        meta: { ip: null, userAgent: null },
      },
      UPLOAD_LINK_TOOL_NAME,
      { folder: 'marketing', [META_REASON]: 'The user asked to upload it.' }
    );

  beforeEach(() => {
    ran.mockClear();
    record.mockClear();
  });

  it('makes ChatGPT no link, and logs the refusal with its reason', async () => {
    const { outcome } = await callAs('ChatGPT');
    expect(outcome.error).toMatchObject({ code: 'INVALID_ARGUMENTS', message: expect.stringContaining('No link was made') });
    expect(ran).not.toHaveBeenCalled();
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ tool: UPLOAD_LINK_TOOL_NAME, status: 'INVALID', reason: 'The user asked to upload it.' })
    );
  });

  it('makes every other client its link', async () => {
    const { outcome } = await callAs('Claude');
    expect(outcome).toEqual({ ok: true, data: { upload_url: 'https://server.duncit.com/upload?ticket=x' } });
    expect(ran).toHaveBeenCalledTimes(1);
  });
});
