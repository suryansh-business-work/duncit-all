import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import type { DeleteAttribution } from '@modules/platform/uploadedFile/uploadedFile.recorder';
import { uploadedFileService } from '@modules/platform/uploadedFile/uploadedFile.service';
import { TutorialModel, type ITutorial } from './tutorial.model';

/**
 * A deleted video takes its uploaded files along: the video, its cover, its
 * other-language recordings and its lower-quality copies each leave their store
 * (VPS or ImageKit) and their Uploads record is marked deleted with the reason,
 * under the person who deleted the video. A file another video still uses stays;
 * a link the Uploads store never held (an outside URL) is left alone. Runs after
 * the video is gone; a file that cannot be removed is logged and the rest still go.
 */
/** What a video holds links in; a video written before other languages or qualities existed has neither field. */
type TutorialLinks = Pick<ITutorial, 'video_url' | 'thumbnail_url'> & Partial<Pick<ITutorial, 'audio_versions' | 'renditions'>>;
type DeletedTutorial = TutorialLinks & Pick<ITutorial, 'title'> & { _id: unknown };

/** The link without its query: what the Uploads store recorded the file under. */
const storedUrl = (link: string) => link.split('?')[0];

/** Every distinct link a video holds. */
export function tutorialFileLinks(doc: TutorialLinks): string[] {
  const links = [
    doc.video_url,
    doc.thumbnail_url,
    ...(doc.audio_versions ?? []).map((version) => version.video_url),
    ...(doc.renditions ?? []).map((rendition) => rendition.url),
  ];
  return [...new Set(links.filter((link): link is string => typeof link === 'string' && link.length > 0))];
}

/** Whether another video still shows this link. */
const stillUsed = (link: string) => {
  const variants = [...new Set([link, storedUrl(link)])];
  return TutorialModel.exists({
    $or: [
      { video_url: { $in: variants } },
      { thumbnail_url: { $in: variants } },
      { 'audio_versions.video_url': { $in: variants } },
      { 'renditions.url': { $in: variants } },
    ],
  });
};

/** Removes the files of a deleted video; how many were removed. */
export async function removeTutorialFiles(doc: DeletedTutorial, who: DeleteAttribution): Promise<number> {
  const reason = `Used by the learning video “${doc.title.slice(0, 120)}”, which was deleted.`;
  const removed = await inSequence<string, number>(tutorialFileLinks(doc), async (link) => {
    try {
      if (await stillUsed(link)) return 0;
      const file = await MediaFileModel.findOne({ url: storedUrl(link), status: { $ne: 'DELETED' } }).select('_id').lean();
      if (!file) return 0;
      await uploadedFileService.remove(String(file._id), reason, who);
      return 1;
    } catch (error) {
      logs.server.error('tutorial', 'deleteTutorialFile', { tutorial_id: String(doc._id), link: storedUrl(link), error });
      return 0;
    }
  });
  return removed.reduce((sum, item) => sum + item, 0);
}
