/**
 * A meeting's recording, for whoever may read the meeting: every stored piece,
 * in order, as one WAV behind a signed link. Each request for a link is written
 * on the meeting, so who listened or downloaded is on record.
 */
import { promises as fs } from 'node:fs';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { getUrlConfigs } from '@config/url-configs';
import { trimTrailingSlash } from '@modules/platform/mailAutomation/gmail.oauth';
import { vpsPrivateNameFromFileId, vpsPrivatePath } from '@modules/platform/upload/vpsMediaStore';
import { logs } from '@observability/log';
import { signedLink } from '@utils/signed-link';
import { NotetakerMeetingModel, type LeanNotetakerMeeting } from './notetaker.model';
import { readableMeeting } from './notetaker.access';
import { ownerName } from './notetaker.calendar';
import { event } from './notetaker.events';

export const RECORDING_PATH = '/upload/notetaker-recording';
/** Long enough to listen to the longest meeting the bot records (240 minutes). */
const LINK_TTL_MS = 4 * 60 * 60_000;
export const WAV_HEADER_BYTES = 44;

export const recordingToken = signedLink('notetaker-recording', LINK_TTL_MS);
export const tokenSubject = (id: string, download: boolean): string => `${id}:${download ? 'download' : 'play'}`;

export interface RecordingPart {
  file: string;
  /** Sound only, the WAV header left out. */
  bytes: number;
}

/** The pieces still on disk, in order. A meeting that followed another one plays that one's. */
export async function recordingParts(meeting: Pick<LeanNotetakerMeeting, 'segments' | 'shared_from'>): Promise<RecordingPart[]> {
  const source = meeting.shared_from ? await NotetakerMeetingModel.findById(meeting.shared_from).select('segments').lean<Pick<LeanNotetakerMeeting, 'segments'>>() : meeting;
  const pieces = [...(source?.segments ?? [])].sort((a, b) => a.index - b.index);
  const parts: RecordingPart[] = [];
  for (const piece of pieces) {
    const name = vpsPrivateNameFromFileId(piece.file_id);
    const file = name ? vpsPrivatePath(name) : null;
    const stat = file ? await fs.stat(file).catch(() => null) : null;
    if (file && stat && stat.size > WAV_HEADER_BYTES) parts.push({ file, bytes: stat.size - WAV_HEADER_BYTES });
  }
  return parts;
}

/** A link that plays or downloads the recording for the next few hours; the request is audited. */
export async function openRecording(user: AuthUser, id: string, download: boolean): Promise<{ url: string; expires_at: string }> {
  const meeting = await readableMeeting(user, id);
  if (!(await recordingParts(meeting)).length) {
    throw new GraphQLError('There is no recording to play. Audio is deleted after the time set in Tech.', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const by = await ownerName(new Types.ObjectId(user.id));
  await NotetakerMeetingModel.updateOne({ _id: meeting._id }, { $push: { events: event(download ? 'RECORDING_DOWNLOADED' : 'RECORDING_PLAYED', by) } }, { timestamps: false });
  logs.server.info('notetaker', 'recording-access', { by: user.id, meeting_id: String(meeting._id), download });
  const { serverUrl } = await getUrlConfigs();
  const token = recordingToken.sign(tokenSubject(String(meeting._id), download));
  return {
    url: `${trimTrailingSlash(serverUrl)}${RECORDING_PATH}/${String(meeting._id)}?token=${token}${download ? '&download=1' : ''}`,
    expires_at: new Date(Date.now() + LINK_TTL_MS).toISOString(),
  };
}
