import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { registerFolderStorage } from '@modules/platform/upload/folderStorage';
import { IMAGEKIT_MAX_BYTES } from '@modules/platform/upload/uploadLimits';
import type { UploadStorage } from '@modules/platform/upload/mediaStore';
import { TutorialSettingsModel, type ITutorialSettings } from './tutorialSettings.model';
import type { TutorialSettingsInput } from './tutorialSettings.validator';

const SINGLETON = { singleton_key: 'tutorials' };

/** The folder the Support portal uploads Learnings videos into. */
export const TUTORIAL_VIDEO_FOLDER = 'support/tutorials';

/** The actions a member may be offered on a video, each one switchable. */
export type TutorialMemberAction =
  | 'allow_comments'
  | 'allow_share'
  | 'allow_download'
  | 'allow_save'
  | 'allow_rating'
  | 'allow_report';

const IMAGEKIT_MAX_MB = IMAGEKIT_MAX_BYTES / (1024 * 1024);

/** The most a video may weigh: the desk's own cap, and never more than its store takes. */
export const effectiveMaxVideoMb = (storage: UploadStorage, maxVideoMb: number) =>
  storage === 'IMAGEKIT' ? Math.min(maxVideoMb, IMAGEKIT_MAX_MB) : maxVideoMb;

const toPub = (doc: ITutorialSettings) => ({
  video_storage: doc.video_storage,
  max_video_mb: doc.max_video_mb,
  effective_max_video_mb: effectiveMaxVideoMb(doc.video_storage, doc.max_video_mb),
  allowed_video_formats: [...doc.allowed_video_formats],
  min_duration_sec: doc.min_duration_sec,
  max_duration_sec: doc.max_duration_sec,
  require_vertical: doc.require_vertical,
  require_thumbnail: doc.require_thumbnail,
  require_description: doc.require_description,
  allow_comments: doc.allow_comments,
  allow_share: doc.allow_share,
  allow_download: doc.allow_download,
  allow_save: doc.allow_save,
  allow_rating: doc.allow_rating,
  allow_report: doc.allow_report,
  show_insights: doc.show_insights,
  updated_at: doc.updated_at.toISOString(),
});

export type TutorialSettingsPub = ReturnType<typeof toPub>;

export const tutorialSettingsService = {
  /** The singleton, created with its defaults the first time anything asks for it. */
  async get(): Promise<TutorialSettingsPub> {
    const doc = await TutorialSettingsModel.findOneAndUpdate(
      SINGLETON,
      { $setOnInsert: SINGLETON },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return toPub(doc);
  },

  async update(input: TutorialSettingsInput, actorId: string): Promise<TutorialSettingsPub> {
    const doc = await TutorialSettingsModel.findOneAndUpdate(
      SINGLETON,
      { $set: { ...input, updated_by: actorId }, $setOnInsert: SINGLETON },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    logs.server.info('tutorialSettings.service', 'updated', { userId: actorId, fields: Object.keys(input) });
    return toPub(doc);
  },

  /** Refuse an action Support has switched off — the apps hide it, the server is the gate. */
  async assertAllowed(action: TutorialMemberAction): Promise<void> {
    const settings = await this.get();
    if (!settings[action]) {
      throw new GraphQLError('This is switched off for Learnings', { extensions: { code: 'FORBIDDEN' } });
    }
  },
};

// Every upload into the Learnings folder — the first copy and the compressed
// one — is kept where Support chose, without the client saying so.
registerFolderStorage(TUTORIAL_VIDEO_FOLDER, async () => (await tutorialSettingsService.get()).video_storage);
