import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { GigJobModel } from '@modules/engagement/gigJob/gigJob.model';
import type { ReportTargetSnapshot } from './report.service';

const noSuchGig = () => new GraphQLError('This gig is no longer there', { extensions: { code: 'NOT_FOUND' } });

/**
 * What Legal sees of a reported gig, copied at report time: its poster can
 * reword it the moment it is reported. The poster's phone and email are left
 * out — a gig never shows them until a member asks, and neither does this. A
 * gig carries no picture of its own, so there is no preview.
 */
export async function gigReportSnapshot(gigId: string): Promise<ReportTargetSnapshot> {
  if (!Types.ObjectId.isValid(gigId)) throw noSuchGig();
  const gig = await GigJobModel.findOne({ _id: gigId, taken_down_at: null })
    .select('title description poster_name poster_user_id')
    .lean();
  if (!gig) throw noSuchGig();
  return {
    target_type: 'GIG',
    target_id: String(gig._id),
    target_owner_id: String(gig.poster_user_id),
    target_preview_url: '',
    target_caption: [gig.title, gig.poster_name, gig.description].filter(Boolean).join('\n').slice(0, 2000),
  };
}

/**
 * Legal's take-down of a reported gig: closed, hidden from everyone but its
 * poster, and the poster cannot reopen it. Returns false when it was already
 * down or gone.
 */
export async function takeDownGig(gigId: string): Promise<boolean> {
  const result = await GigJobModel.updateOne(
    { _id: gigId, taken_down_at: null },
    { $set: { status: 'CLOSED', taken_down_at: new Date() } }
  );
  return result.modifiedCount > 0;
}
