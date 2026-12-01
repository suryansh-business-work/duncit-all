import { ToolInputError } from './validate';

/**
 * Upload links, and the client that can never use one.
 *
 * A link asks the client to POST the file to the server itself. ChatGPT runs
 * its code with no internet, so every link it was handed went unused and it
 * reported the server as unreachable — twice, the second time with the tool's
 * own words calling a link the last resort. So it is refused, and the answer
 * says how the file does travel. Every other client still gets its link.
 */

export const UPLOAD_TOOL_NAME = 'uploads_upload_file';
export const UPLOAD_LINK_TOOL_NAME = 'uploads_create_upload_link';

/** What to do when a file did not come through, in the order that works. */
export const HAND_OVER_FILE = [
  `Call ${UPLOAD_TOOL_NAME} itself, not through mcp_call_tool, with file set to the picture or file from this chat, attached by the user or made here (in ChatGPT its path, such as /mnt/data/poster.png): ChatGPT puts its download_url and file_id in place.`,
  'If that fails, ask the user to save the file and attach it in this chat, and pass the attachment as file; or to put it up on the Upload page of the Uploads console and give you its public link.',
  'Do not save a post or any other record without the file it needs unless the user says so.',
].join(' ');

const isChatGpt = (clientName: string): boolean => clientName.toLowerCase().includes('chatgpt');

/** Refuses an upload link to a client whose own sandbox cannot reach it. */
export function assertLinkUsable(toolName: string, args: Record<string, unknown>, clientName: string): void {
  const asksForLink = toolName === UPLOAD_LINK_TOOL_NAME || (toolName === UPLOAD_TOOL_NAME && args.signed_url === true);
  if (!asksForLink || !isChatGpt(clientName)) return;
  throw new ToolInputError(
    'INVALID_ARGUMENTS',
    `No link was made: ChatGPT runs its code without internet, so it cannot POST a file to one. The Duncit server is fine. ${HAND_OVER_FILE}`
  );
}
