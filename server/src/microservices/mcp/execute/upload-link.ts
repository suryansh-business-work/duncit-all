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

/**
 * What to do when a file did not come through, in the order that works.
 *
 * ChatGPT fills a file parameter only with a file the user ATTACHED: a file
 * made in its own sandbox (/mnt/data/…) reaches the tool as that bare path,
 * which the server cannot open (every such call in the activity log, 4 Dec
 * 2026; OpenAI documents file parameters for attachments only). The bytes of
 * a sandbox file do travel as file_base64, at full size (the 1080×1350
 * banners of 1 Dec 2026), so that is the way for a generated file.
 */
export const HAND_OVER_FILE = [
  `A file the user attached in this chat: call ${UPLOAD_TOOL_NAME} itself, not through mcp_call_tool, with file set to that attachment; ChatGPT puts its download_url and file_id in place.`,
  'A file made in your own sandbox (a path such as /mnt/data/poster.png: a picture you generated, edited or cropped there) is not handed over that way: read its bytes there and send them as file_base64 with file_name, unchanged (never shrink or re-encode it first), up to about 10 MB; a bigger one in parts with uploads_start_chunked_upload.',
  'If neither works, ask the user to save the file and attach it in this chat, and pass the attachment as file; or to put it up on the Upload page of the Uploads console and give you its public link.',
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
