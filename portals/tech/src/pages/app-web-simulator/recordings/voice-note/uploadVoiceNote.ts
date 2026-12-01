import type { ApolloClient } from '@apollo/client';
import { uploadFileWithTicket } from '@duncit/media-picker';
import { VOICE_NOTE_UPLOAD_LINK } from '../queries';
import type { VoiceClip } from './useVoiceRecorder';

const FOLDER = '/simulator/voice-notes';

/** Keeps a voice note in Uploads, through the portal's own uploader, and answers with its id there. */
export async function uploadVoiceNote(client: ApolloClient, clip: VoiceClip, failed: string): Promise<string> {
  const file_name = `voice-note.${clip.extension}`;
  const { data } = await client.mutate({
    mutation: VOICE_NOTE_UPLOAD_LINK,
    variables: { folder: FOLDER, file_name, mime_type: clip.mime, surface: 'PORTALS' },
  });
  if (!data) throw new Error(failed);
  const link = new URL(data.createUploadLink.upload_url);
  const stored = await uploadFileWithTicket(new File([clip.blob], file_name, { type: clip.mime }), {
    uploadUrl: `${link.origin}${link.pathname}`,
    ticket: link.searchParams.get('ticket') ?? '',
  });
  if (typeof stored.id !== 'string') throw new TypeError(failed);
  return stored.id;
}
