import { isDuplicateKeyError } from '@utils/mongo-error';
import { TUTORIAL_LANGUAGES, type TutorialLanguage } from '@modules/support/tutorial/tutorial.model';
import { VideoCaptionModel, type IVideoCaption, type VideoCaptionCue, type VideoCaptionOwner, type VideoCaptionStatus } from './videoCaption.model';

/** One owner's caption rows: read, written by an automatic run, or corrected by a person. */

export interface CaptionKey {
  owner_kind: VideoCaptionOwner;
  owner_id: string;
}

export interface AutoResult {
  status: VideoCaptionStatus;
  cues?: VideoCaptionCue[];
  error?: string;
}


export const toTrackPub = (doc: Pick<IVideoCaption, 'language' | 'status' | 'source' | 'cues' | 'error' | 'updated_at'>) => ({
  language: doc.language,
  status: doc.status,
  source: doc.source,
  cues: doc.cues.map((cue) => ({ start_ms: cue.start_ms, end_ms: cue.end_ms, text: cue.text })),
  error: doc.error || null,
  updated_at: doc.updated_at.toISOString(),
});

export type VideoCaptionTrackPub = ReturnType<typeof toTrackPub>;

/** Every language's track of one owner, English first. */
export async function tracksOf(key: CaptionKey, readyOnly = false) {
  const filter = readyOnly ? { ...key, status: 'READY' } : key;
  const docs = await VideoCaptionModel.find(filter).lean<IVideoCaption[]>();
  return docs.sort((a, b) => TUTORIAL_LANGUAGES.indexOf(a.language) - TUTORIAL_LANGUAGES.indexOf(b.language)).map(toTrackPub);
}

/**
 * An automatic result into one language's track. A track a person corrected
 * for this very video is left alone (unless `overrideEdited`, the portal's
 * Regenerate): the filter skips it, so the upsert's insert meets the unique
 * index and is refused. Answers whether it wrote.
 */
export async function writeAutoTrack(
  key: CaptionKey,
  language: TutorialLanguage,
  videoUrl: string,
  result: AutoResult,
  overrideEdited = false
): Promise<boolean> {
  const filter = { ...key, language, ...(overrideEdited ? {} : { $nor: [{ source: 'EDITED', video_url: videoUrl }] }) };
  const fields = { status: result.status, source: 'AUTO', video_url: videoUrl, cues: result.cues ?? [], error: result.error ?? '' };
  try {
    await VideoCaptionModel.updateOne(filter, { $set: fields }, { upsert: true });
    return true;
  } catch (error) {
    if (isDuplicateKeyError(error)) return false;
    throw error;
  }
}

/** The same result into both languages; answers how many tracks it wrote. */
export async function writeAutoTracks(key: CaptionKey, videoUrl: string, result: AutoResult, overrideEdited = false): Promise<number> {
  const written = await Promise.all(TUTORIAL_LANGUAGES.map((language) => writeAutoTrack(key, language, videoUrl, result, overrideEdited)));
  return written.filter(Boolean).length;
}

/** Whether a person corrected this language's track for this very video. */
export async function isEditedFor(key: CaptionKey, language: TutorialLanguage, videoUrl: string): Promise<boolean> {
  return (await VideoCaptionModel.exists({ ...key, language, source: 'EDITED', video_url: videoUrl })) !== null;
}

/** A person's cues: READY and EDITED, for the video the owner has now. */
export async function saveEditedTrack(key: CaptionKey, language: TutorialLanguage, videoUrl: string, cues: VideoCaptionCue[]) {
  const doc = await VideoCaptionModel.findOneAndUpdate(
    { ...key, language },
    { $set: { status: 'READY', source: 'EDITED', video_url: videoUrl, cues, error: '' } },
    { upsert: true, new: true }
  ).lean<IVideoCaption>();
  return toTrackPub(doc as IVideoCaption);
}
