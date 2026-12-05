import type { FieldDocs } from '../field-docs';

/** Putting a file up (Uploads): a link, parts, and where its public_url goes on a social post. */

const UPLOAD_ID = 'The upload_id uploads_start_chunked_upload answered with. Only the person who opened it can use it.';

const LINK_SUMMARY =
  'A one-time link (10 min) to POST one file to, as multipart field file: for a person, a script or a coding agent on a computer that reaches the internet. Not for a chat, whose sandbox has no internet: use uploads_upload_file with file there. ChatGPT is refused. Any signed-in person for AUTO + PUBLIC; choosing a store or PRIVATE needs the Uploads write roles.';

const POST_SUMMARY =
  'A picture or video goes in input.media as the public_url of a file put up first with uploads_upload_file. Instagram takes no post without one, so ask the user before saving one with none.';

const POST_MEDIA_URL =
  'The public https link of the picture or video: the public_url uploads_upload_file answers with (on the gateway, Uploads, Admin, Tech and Marketing connectors). Never an upload_url or a /mnt/data path.';

const POST_ARGS = { 'input.media[].url': POST_MEDIA_URL, 'input.media_url': POST_MEDIA_URL };

export const UPLOAD_PART_DOCS: FieldDocs = {
  'MUTATION:createUploadLink': { summary: LINK_SUMMARY },
  'MUTATION:createScheduledSocialPost': {
    summary: `Save a post on the social calendar as a DRAFT, to SCHEDULE or to publish NOW. ${POST_SUMMARY}`,
    args: POST_ARGS,
  },
  'MUTATION:updateScheduledSocialPost': { summary: `Change a post on the social calendar. ${POST_SUMMARY}`, args: POST_ARGS },
  'QUERY:uploadSession': { args: { upload_id: 'An upload link or a chunked upload you opened.' } },
  'MUTATION:startChunkedUpload': {
    args: {
      file_name: 'The name with its extension, e.g. menu.pdf. The real type is read from the bytes.',
      total_chunks: { text: 'How many parts you will send, each at most 10 MB decoded.', minimum: 1, maximum: 4000 },
      mime_type: 'The type, e.g. application/pdf, when you know it.',
      folder: 'The folder to keep it in, e.g. /pods/covers. Default: the surface’s own.',
      description: 'What the file is, for the Uploads console. Up to 500 characters.',
    },
  },
  'MUTATION:uploadFileChunk': {
    args: { upload_id: UPLOAD_ID, chunk_index: { text: 'Which part this is, counted from 0.', minimum: 0, maximum: 3999 } },
  },
  'MUTATION:completeChunkedUpload': { args: { upload_id: UPLOAD_ID } },
  'MUTATION:cancelChunkedUpload': { args: { upload_id: UPLOAD_ID } },
};
