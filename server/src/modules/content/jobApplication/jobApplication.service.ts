import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { JobApplicationModel, type IJobApplication, type JobApplicationStatus } from './jobApplication.model';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { assertCanApply, notifyHrOfApplication } from '@modules/content/careers/careers.apply';

const toPub = (a: IJobApplication) => ({
  id: String(a._id),
  role_content_id: a.role_content_id ? String(a.role_content_id) : null,
  role_title: a.role_title,
  name: a.name,
  email: a.email,
  phone: a.phone ?? '',
  resume_url: a.resume_url ?? '',
  portfolio_url: a.portfolio_url ?? '',
  cover_note: a.cover_note ?? '',
  status: a.status,
  created_at: a.created_at?.toISOString?.() ?? '',
  updated_at: a.updated_at?.toISOString?.() ?? '',
});

/** Allowlists for the shared table engine (jobApplicationsTable — DUNCIT TABLE CONTRACT v1). */
const JOB_APPLICATION_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['role_title', 'name', 'email'],
  sortFields: {
    role_title: 'role_title',
    name: 'name',
    email: 'email',
    status: 'status',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    role_content_id: { type: 'enum' },
    status: { type: 'enum' },
    role_title: { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const jobApplicationService = {
  /** Public submit from the careers page. Soft-dedupes rapid re-submits of the
   * same email+role so a double-click doesn't create twins. */
  async submit(input: any) {
    const roleId =
      input.role_content_id && Types.ObjectId.isValid(input.role_content_id)
        ? new Types.ObjectId(input.role_content_id)
        : null;
    // Refuses a closed or expired opening, and names the role as the opening does.
    const job = await assertCanApply(roleId, input);
    const roleTitle = job?.title ?? input.role_title;
    const recent = await JobApplicationModel.findOne({
      email: input.email,
      role_title: roleTitle,
      created_at: { $gte: new Date(Date.now() - 60_000) },
    });
    if (recent) {
      return { ok: true, message: 'Application received — we already have your submission.' };
    }
    await JobApplicationModel.create({
      role_content_id: roleId,
      role_title: roleTitle,
      name: input.name,
      email: input.email,
      phone: input.phone ?? '',
      resume_url: input.resume_url ?? '',
      portfolio_url: input.portfolio_url ?? '',
      cover_note: input.cover_note ?? '',
    });
    // Not awaited: the applicant does not wait on HR's mail, and it never throws.
    notifyHrOfApplication(job, input).catch(() => undefined);
    return { ok: true, message: "Application received — the team will reach out if it's a match." };
  },

  async list(status?: JobApplicationStatus | null) {
    const q: any = {};
    if (status) q.status = status;
    const docs = await JobApplicationModel.find(q).sort({ created_at: -1 }).limit(500);
    return docs.map(toPub);
  },

  /** Server-side table page (search/filter/sort/paginate) for the jobApplicationsTable query. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IJobApplication>(
      JobApplicationModel,
      {},
      input,
      JOB_APPLICATION_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async updateStatus(id: string, status: JobApplicationStatus) {
    if (!Types.ObjectId.isValid(id)) {
      throw new GraphQLError('Invalid application id', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const doc = await JobApplicationModel.findByIdAndUpdate(id, { $set: { status } }, { new: true });
    if (!doc) throw new GraphQLError('Application not found', { extensions: { code: 'NOT_FOUND' } });
    return toPub(doc);
  },

  async remove(id: string) {
    const r = await JobApplicationModel.deleteOne({ _id: new Types.ObjectId(id) });
    return r.deletedCount > 0;
  },
};
