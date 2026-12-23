import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { TutorialModel } from '@modules/support/tutorial/tutorial.model';
import { tutorialSettingsService } from '@modules/support/tutorial/tutorialSettings.service';
import { PUBLIC_AUDIENCE } from '@modules/support/tutorial/tutorial.audience';
import type { ReportTargetSnapshot } from './report.service';

const noSuchTutorial = () => new GraphQLError('This video is no longer there', { extensions: { code: 'NOT_FOUND' } });

/**
 * What Legal sees of a reported Learnings video, copied at report time: Support
 * can edit or delete it afterwards. It has no member behind it, so no owner —
 * the desk that published it is not "the person whose content was reported".
 * A staff-only video is not a member's to report: to them it does not exist.
 */
export async function tutorialReportSnapshot(tutorialId: string): Promise<ReportTargetSnapshot> {
  await tutorialSettingsService.assertAllowed('allow_report');
  if (!Types.ObjectId.isValid(tutorialId)) throw noSuchTutorial();
  const doc = await TutorialModel.findOne({ _id: tutorialId, status: 'PUBLISHED', ...PUBLIC_AUDIENCE })
    .select('title description video_url thumbnail_url')
    .lean();
  if (!doc) throw noSuchTutorial();
  return {
    target_type: 'TUTORIAL',
    target_id: String(doc._id),
    target_owner_id: null,
    target_preview_url: doc.thumbnail_url || doc.video_url,
    target_caption: [doc.title, doc.description].filter(Boolean).join('\n').slice(0, 2000),
  };
}

/**
 * Legal's take-down of a reported video: it goes back to draft, so no member
 * sees it, and Support still has the file to fix. Returns false when it was
 * already down or gone.
 */
export async function takeDownTutorial(tutorialId: string): Promise<boolean> {
  const result = await TutorialModel.updateOne(
    { _id: tutorialId, status: 'PUBLISHED' },
    { $set: { status: 'DRAFT' } }
  );
  return result.modifiedCount > 0;
}
