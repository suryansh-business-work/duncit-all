import { Types } from 'mongoose';
import { WebsiteContentModel, type IWebsiteContent } from '@modules/content/websiteContent/websiteContent.model';
import { applicationCounts } from './jobApplications.stats';
import { careerSettingsService, type CareerSettings } from './careerSettings.service';
import { toJobPost } from './jobPost.mapper';
import { openJobsFilter } from './jobStatus';

const PUBLIC_SORT = { sort_order: 1, published_at: -1, created_at: -1 } as const;

/** Public shape of some rows; applicant counts only when Settings shows them. */
async function toPublic(docs: IWebsiteContent[], settings: CareerSettings) {
  const countOf = settings.show_applicant_count ? await applicationCounts(docs.map((d) => d._id as Types.ObjectId)) : null;
  return docs.map((doc) =>
    toJobPost(doc, { staff: false, settings, applicants: countOf ? countOf(String(doc._id)).applicants : null })
  );
}

export const publicJobPostService = {
  /** Live roles in their order; closed and expired ones only when Settings says so. */
  async list() {
    const settings = await careerSettingsService.get();
    const docs = await WebsiteContentModel.find({
      type: 'CAREERS',
      is_published: true,
      ...(settings.show_closed_jobs ? {} : openJobsFilter()),
    }).sort(PUBLIC_SORT);
    return toPublic(docs, settings);
  },

  /** One published role by its address, closed or expired included; null for a draft or no such role. */
  async bySlug(slug: string) {
    const doc = await WebsiteContentModel.findOne({ type: 'CAREERS', slug: slug.trim().toLowerCase(), is_published: true });
    if (!doc) return null;
    const [post] = await toPublic([doc], await careerSettingsService.get());
    return post;
  },

  async publicSettings() {
    const { hr_email, hr_name, hr_phone, country_code } = await careerSettingsService.get();
    return { hr_email, hr_name, hr_phone, country_code };
  },

  /** A visitor opened a job page. `first` marks the first time in that browser session. */
  async recordView(id: string, first: boolean) {
    if (!Types.ObjectId.isValid(id)) return false;
    // timestamps: false — a view is not an edit, and `updated_at` feeds the sitemap.
    const result = await WebsiteContentModel.updateOne(
      { _id: id, type: 'CAREERS', is_published: true },
      { $inc: { 'job.view_count': 1, 'job.unique_view_count': first ? 1 : 0 }, $set: { 'job.last_viewed_at': new Date() } },
      { timestamps: false }
    );
    return result.matchedCount > 0;
  },
};
