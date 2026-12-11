import { z } from 'zod';
import { ToolInputError } from '../../execute/validate';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { runCrm as runOperation } from '../crm/lead-tools.shared';
import { defineTool, issuesText } from '../define';
import type { CuratedTool } from '../tool.types';
import { DOWNLOAD_OPERATIONS, DOWNLOAD_OPERATION_NAMES } from './download-file.operations';
import { storeDownload } from './download-file.store';

/**
 * uploads_download_file — a console download (an invoice, ticket, payslip,
 * statement, label, poster, WhatsApp file…) as a link, instead of a whole file
 * in the chat. The operation runs as the signed-in person through the same
 * GraphQL their console sends, so its own resolver decides whose file it is;
 * the file is kept privately and the link saves it for the next ten minutes.
 */

const OPERATION_LIST = Object.entries(DOWNLOAD_OPERATIONS)
  .map(([name, operation]) => `${name} (${operation.what}; arguments: ${Object.keys(operation.args.shape).join(', ')})`)
  .join('; ');

const tool = defineTool({
  name: 'uploads_download_file',
  title: 'Download a file',
  description: `[My account · Read-only] Get a file the person can download in their console as a link instead of its content: the operation runs with their own permissions, exactly as the console does, and the answer is a private link that saves the file for the next 10 minutes (expires_at), with its name, type and size. Give the user the link; never paste or guess file contents. Operations: ${OPERATION_LIST}. Pass that operation's arguments in arguments, with what the user told you: never invent an id or the text printed on a poster or label.`,
  category: 'account',
  listedOn: [GATEWAY_ENDPOINT],
  schema: z
    .object({
      operation: z.enum(DOWNLOAD_OPERATION_NAMES).describe('Which download, as listed in the description.'),
      arguments: z.record(z.string(), z.unknown()).optional().describe("That operation's arguments, by name."),
    })
    .strict(),
  async run(context, args) {
    const operation = DOWNLOAD_OPERATIONS[args.operation];
    const parsed = operation.args.safeParse(args.arguments ?? {});
    if (!parsed.success) throw new ToolInputError('INVALID_ARGUMENTS', `${args.operation}: ${issuesText(parsed.error)}`);
    const checked = parsed.data as Record<string, string>;
    const value = await runOperation<unknown>(context, operation.document, operation.variables?.(checked) ?? checked, args.operation);
    const file = operation.file(value, checked);
    if (!file) return { operation: args.operation, found: false, summary: 'There is no file to download here.' };
    const stored = await storeDownload(file);
    return {
      operation: args.operation,
      found: true,
      summary: `${stored.file_name} is ready: the link saves it until ${stored.expires_at}.`,
      ...stored,
    };
  },
});

/** Filed under My account, and offered too under every console whose files it downloads. */
export const downloadFileTool: CuratedTool = {
  ...tool,
  alsoIn: ['legal', 'pods', 'hr', 'employee', 'finance', 'venues', 'loyalty', 'simulator', 'crm'],
};
