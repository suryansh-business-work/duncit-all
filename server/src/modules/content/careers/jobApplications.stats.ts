import type { Types } from 'mongoose';
import { JobApplicationModel } from '@modules/content/jobApplication/jobApplication.model';
import { NO_APPLICATIONS, type ApplicationCounts } from './jobPost.mapper';


interface Grouped {
  _id: Types.ObjectId;
  applications: number;
  emails: string[];
  new_applications: number;
}

/** Applications, distinct applicants and unread ones, per job id. */
export async function applicationCounts(ids: readonly Types.ObjectId[]): Promise<(id: string) => ApplicationCounts> {
  const rows = await JobApplicationModel.aggregate<Grouped>([
    { $match: { role_content_id: { $in: [...ids] } } },
    {
      $group: {
        _id: '$role_content_id',
        applications: { $sum: 1 },
        emails: { $addToSet: '$email' },
        new_applications: { $sum: { $cond: [{ $eq: ['$status', 'NEW'] }, 1, 0] } },
      },
    },
  ]);
  const byId = new Map(
    rows.map((row) => [
      String(row._id),
      { applications: row.applications, applicants: row.emails.length, new_applications: row.new_applications },
    ])
  );
  return (id) => byId.get(id) ?? NO_APPLICATIONS;
}
