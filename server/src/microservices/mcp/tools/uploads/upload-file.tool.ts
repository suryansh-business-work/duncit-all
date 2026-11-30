import { GraphQLError, parse, type DocumentNode } from 'graphql';
import { z } from 'zod';
import { UPLOAD_FILE_LIMITS } from '../../catalog/limits';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT, MAX_BASE64_FILE_CHARS } from '../../mcp.constants';
import { defineTool } from '../define';
import type { ToolContext } from '../tool.types';

/**
 * uploads_upload_file — put one file into Duncit's media store from inside the
 * MCP call itself.
 *
 * An upload link asks the AI client to POST to server.duncit.com, which a chat's
 * sandbox usually cannot do: ChatGPT's has no internet, so every link it was
 * handed went unused. Here the file comes to the server one of three ways that
 * do not need the client to reach anything:
 *
 *  - `file`: ChatGPT hands the tool a file from the conversation as
 *    `{ download_url, file_id }` (declared in `_meta`, see FILE_PARAMS) and the
 *    server downloads it;
 *  - `file_url`: the server downloads a public https link;
 *  - `file_base64`: the content itself.
 *
 * A signed link (`signed_url: true`) stays as the fourth, for a client that can
 * reach the internet. All go through the same GraphQL operations as the Uploads
 * console, as the signed-in person, so the same roles and checks apply.
 *
 * Hand-written rather than derived from GraphQL so that it can be listed on the
 * gateway itself: a client only passes a file to a tool it sees directly, never
 * to one it reaches through mcp_call_tool.
 */

export const UPLOAD_TOOL_NAME = 'uploads_upload_file';

/** The tool parameter ChatGPT may fill with a file from the conversation. */
const FILE_PARAMS = { 'openai/fileParams': ['file'] } as const;

const STORED = /* GraphQL */ `
  id
  file_id
  public_url
  storage
  visibility
  file_name
  mime_type
  size_bytes
  folder
  description
  checksum_sha256
  duplicate
  social_media_ready
  created_at
`;

const UPLOAD_CONTENT = parse(/* GraphQL */ `
  mutation McpUploadFileContent(
    $file_base64: String!
    $file_name: String!
    $mime_type: String
    $folder: String
    $storage: UploadStorage
    $visibility: MediaVisibility
    $description: String
  ) {
    uploadFileContent(
      file_base64: $file_base64
      file_name: $file_name
      mime_type: $mime_type
      folder: $folder
      storage: $storage
      visibility: $visibility
      description: $description
    ) {
      ${STORED}
    }
  }
`);

const IMPORT_URL = parse(/* GraphQL */ `
  mutation McpImportUploadFromUrl(
    $url: String!
    $file_name: String
    $folder: String
    $storage: UploadStorage
    $visibility: MediaVisibility
    $description: String
  ) {
    importUploadFromUrl(
      url: $url
      file_name: $file_name
      folder: $folder
      storage: $storage
      visibility: $visibility
      description: $description
    ) {
      ${STORED}
    }
  }
`);

const CREATE_LINK = parse(/* GraphQL */ `
  mutation McpCreateUploadLink(
    $file_name: String
    $mime_type: String
    $folder: String
    $storage: UploadStorage
    $visibility: MediaVisibility
    $description: String
  ) {
    createUploadLink(
      file_name: $file_name
      mime_type: $mime_type
      folder: $folder
      storage: $storage
      visibility: $visibility
      description: $description
      surface: "PORTALS"
    ) {
      upload_id
      upload_url
      expires_at
      max_bytes
      curl_example
    }
  }
`);

const schema = z
  .object({
    file: z
      .object({
        download_url: z.string().min(1).max(8000).describe('Filled in by the AI client: where the server downloads the file from.'),
        file_id: z.string().max(400).optional().describe('Filled in by the AI client.'),
        file_name: z.string().max(400).optional(),
        mime_type: z.string().max(200).optional(),
      })
      .optional()
      .describe('A file attached to or generated in this conversation. Use it when your client can pass files (ChatGPT can). Never write it by hand.'),
    file_url: z.string().min(8).max(2048).optional().describe('A public https link to the file, which the server downloads.'),
    file_base64: z
      .string()
      .min(1)
      .max(MAX_BASE64_FILE_CHARS)
      .optional()
      .describe('The whole file as base64, optionally after data:<mime>;base64, (a file of up to about 10 MB). For more, or if you cannot write it all in one call, use uploads_start_chunked_upload.'),
    signed_url: z
      .literal(true)
      .optional()
      .describe('Ask for a one-time link to POST the file to instead. Only useful when your own sandbox can reach the internet, or to hand to the user.'),
    file_name: z.string().min(1).max(200).optional().describe('The name with its extension, e.g. "poster.png". Required with file_base64.'),
    mime_type: z.string().max(200).optional().describe('E.g. "image/png". It is checked against the content, so leave it out when unsure.'),
    folder: z.string().max(200).optional().describe('Where to file it, e.g. "marketing/banners". Default: "uploads".'),
    storage: z
      .enum(['AUTO', 'VPS', 'IMAGEKIT'])
      .default('AUTO')
      .describe('AUTO: ImageKit up to 20 MB, the VPS above. VPS: straight to the VPS, whatever the size. IMAGEKIT: ImageKit only.'),
    visibility: z
      .enum(['PUBLIC', 'PRIVATE'])
      .default('PUBLIC')
      .describe('PUBLIC: anyone with the link, needed to publish on Instagram or Facebook. PRIVATE: no public link; use it for anything personal or confidential.'),
    description: z.string().max(500).optional().describe('What the file is, in a few words.'),
  })
  .strict();

type UploadArgs = z.infer<typeof schema>;

const SOURCES = ['file', 'file_url', 'file_base64', 'signed_url'] as const;

/** The one source given; a sentence the model can act on when there is none, or more than one. */
export function sourceOf(args: UploadArgs): (typeof SOURCES)[number] {
  const given = SOURCES.filter((key) => args[key] !== undefined);
  if (given.length === 1) return given[0];
  const problem = given.length ? `You passed ${given.join(' and ')}.` : 'You passed none.';
  throw new ToolInputError('INVALID_ARGUMENTS', `Pass exactly one of ${SOURCES.join(', ')}. ${problem}`);
}

/** A sandbox path or an http address, caught before the server tries to download it. */
function assertHttps(field: string, url: string): void {
  if (/^https:\/\//i.test(url.trim())) return;
  throw new ToolInputError(
    'INVALID_ARGUMENTS',
    `${field} must be an https link the server can open. A path on your own side (such as /mnt/data/…) cannot be read from here: pass the file as file, as file_base64, or in parts with uploads_start_chunked_upload.`
  );
}

async function run(context: ToolContext, document: DocumentNode, field: string, variables: Record<string, unknown>): Promise<unknown> {
  const { data, errors } = await context.execute(document, variables);
  const value = (data as Record<string, unknown> | null | undefined)?.[field];
  const first = errors?.[0];
  if ((value === null || value === undefined) && first) throw new GraphQLError(first.message, { extensions: { ...first.extensions } });
  return value ?? null;
}

function download(context: ToolContext, args: UploadArgs, field: string, url: string, fileName: string | undefined, kept: Record<string, unknown>) {
  assertHttps(field, url);
  return run(context, IMPORT_URL, 'importUploadFromUrl', { ...kept, url, file_name: args.file_name ?? fileName });
}

export const uploadFileTool = defineTool({
  name: UPLOAD_TOOL_NAME,
  title: 'Upload a file',
  description: [
    '[Uploads · Writes data] Stores one image, video, audio file, PDF, Office document, text, CSV or ZIP in Duncit and returns its record: file_id, public_url (the permanent https link), storage, file_name, mime_type, size_bytes, folder and created_at.',
    'Pass exactly one source: file (a file from this conversation, on clients that pass files), file_url (a public https link), file_base64 (the content, up to about 10 MB), or signed_url: true (a one-time link to POST to; the last resort, because most chat sandboxes cannot reach the internet).',
    'storage VPS keeps it on the VPS whatever its size, IMAGEKIT on ImageKit, AUTO decides. Files over about 10 MB without a link: uploads_start_chunked_upload.',
    'Example: {"file_base64":"iVBORw0KGgo…","file_name":"poster.png","storage":"VPS","folder":"marketing/posters","mcp_reason":"The user asked to upload the poster."}',
    'Needs the Uploads manager role. public_url is what to give the user or to publish; an upload_url never is.',
  ].join(' '),
  category: 'uploads',
  risk: 'WRITE',
  outward: true,
  listedOn: [GATEWAY_ENDPOINT, 'uploads', 'admin', 'tech'],
  limits: UPLOAD_FILE_LIMITS,
  meta: FILE_PARAMS,
  schema,
  async run(context, args) {
    const source = sourceOf(args);
    const kept = { folder: args.folder, storage: args.storage, visibility: args.visibility, description: args.description };
    if (source === 'file' && args.file) {
      return download(context, args, 'file', args.file.download_url, args.file.file_name, kept);
    }
    if (source === 'file_url' && args.file_url) return download(context, args, 'file_url', args.file_url, undefined, kept);
    if (source === 'signed_url') {
      const link = await run(context, CREATE_LINK, 'createUploadLink', { ...kept, file_name: args.file_name, mime_type: args.mime_type });
      return {
        link,
        next: 'POST the file to upload_url, then call uploads_upload_session with upload_id for its public_url. If your sandbox cannot reach the internet, give the user the curl_example instead.',
      };
    }
    if (!args.file_name) throw new ToolInputError('INVALID_ARGUMENTS', 'file_name is required with file_base64: the name with its extension, e.g. "poster.png".');
    return run(context, UPLOAD_CONTENT, 'uploadFileContent', {
      ...kept,
      file_base64: args.file_base64,
      file_name: args.file_name,
      mime_type: args.mime_type,
    });
  },
});
