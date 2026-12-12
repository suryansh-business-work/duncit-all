import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { WebsiteContentModel, type IWebsiteContent } from '@modules/content/websiteContent/websiteContent.model';
import { slugify } from '@modules/content/websiteContent/websiteContent.service';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { applicationCounts } from './jobApplications.stats';
import { careerSettingsService } from './careerSettings.service';
import { toJobPostAdmin } from './jobPost.mapper';
import { RESERVED_JOB_SLUGS, type JobPostData } from './jobPost.validator';

const JOB_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['title', 'slug', 'category', 'job.location'],
  sortFields: {
    title: 'title',
    department: 'category',
    location: 'job.location',
    apply_by: 'job.apply_by',
    view_count: 'job.view_count',
    sort_order: 'sort_order',
    published_at: 'published_at',
    created_at: 'created_at',
  },
  filterFields: {
    title: { type: 'string' },
    department: { type: 'string', path: 'category' },
    location: { type: 'string', path: 'job.location' },
    employment_type: { type: 'enum', path: 'job.employment_type' },
    work_mode: { type: 'enum', path: 'job.work_mode' },
    is_published: { type: 'boolean' },
    applications_closed: { type: 'boolean', path: 'job.applications_closed' },
    apply_by: { type: 'date', path: 'job.apply_by' },
    created_at: { type: 'date' },
  },
  defaultSort: { sort_order: 1, created_at: -1 },
};

const notFound = () => new GraphQLError('Job not found', { extensions: { code: 'NOT_FOUND' } });

/** Input field → the column it is stored in, where the two names differ. */
const COLUMN: Record<string, string> = { department: 'category', description: 'body' };

/** The content columns and the `job.*` paths one save writes; view counters are never among them. */
function writeOf(input: JobPostData, currentSlug?: string) {
  const { title, slug: asked, department, summary, description, image_url, is_published, sort_order, published_at, ...job } = input;
  // An existing job keeps its address unless a new one is asked for: it has been shared and indexed.
  const slug = slugify(asked || currentSlug || title);
  if (!slug || RESERVED_JOB_SLUGS.includes(slug)) {
    throw new GraphQLError('Choose a different web address (slug) for this job', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const jobPaths = Object.fromEntries(Object.entries(job).map(([key, value]) => [`job.${key}`, value]));
  return {
    title,
    slug,
    category: department,
    summary,
    body: description,
    image_url,
    is_published,
    sort_order,
    published_at: published_at ?? (is_published ? new Date() : null),
    ...jobPaths,
  };
}

const conflictAsMessage = (error: unknown) => {
  if ((error as { code?: number }).code !== 11000) return error;
  return new GraphQLError('Another job already uses this web address (slug)', { extensions: { code: 'CONFLICT' } });
};

async function findJob(id: string) {
  const doc = Types.ObjectId.isValid(id) ? await WebsiteContentModel.findOne({ _id: id, type: 'CAREERS' }) : null;
  if (!doc) throw notFound();
  return doc;
}

async function toRows(docs: IWebsiteContent[]) {
  const [settings, countOf] = await Promise.all([
    careerSettingsService.get(),
    applicationCounts(docs.map((d) => d._id as Types.ObjectId)),
  ]);
  return docs.map((doc) => toJobPostAdmin(doc, settings, countOf(String(doc._id))));
}

const toRow = async (doc: IWebsiteContent) => (await toRows([doc]))[0];

export const adminJobPostService = {
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IWebsiteContent>(
      WebsiteContentModel,
      { type: 'CAREERS' },
      input,
      JOB_TABLE_CONFIG
    );
    return { rows: await toRows(docs), total, page, page_size };
  },

  async get(id: string) {
    return toRow(await findJob(id));
  },

  async create(input: JobPostData) {
    try {
      return await toRow(await WebsiteContentModel.create({ type: 'CAREERS', ...writeOf(input) }));
    } catch (error) {
      throw conflictAsMessage(error);
    }
  },

  /** `sent` names the fields the caller gave: the others keep what is saved. */
  async update(id: string, input: JobPostData, sent: ReadonlySet<string>) {
    const current = await findJob(id);
    // A date already given to readers is kept when the form sends none.
    const data = writeOf({ ...input, published_at: input.published_at ?? current.published_at }, current.slug);
    // The publish date is always written: publishing a draft is what first dates it.
    const always = new Set(['slug', 'published_at']);
    const columns = new Set([...sent].map((field) => COLUMN[field] ?? field));
    const changed = Object.entries(data).filter(([path]) => always.has(path) || columns.has(path.replace('job.', '')));
    try {
      current.set(Object.fromEntries(changed));
      return await toRow(await current.save());
    } catch (error) {
      throw conflictAsMessage(error);
    }
  },
};
