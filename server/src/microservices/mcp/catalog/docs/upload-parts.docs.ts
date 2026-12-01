import type { FieldDocs } from '../field-docs';

/** A file sent in parts (Uploads). */

const UPLOAD_ID = 'The upload_id uploads_start_chunked_upload answered with. Only the person who opened it can use it.';

export const UPLOAD_PART_DOCS: FieldDocs = {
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
