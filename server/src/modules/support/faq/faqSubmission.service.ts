import { z } from 'zod';
import { GraphQLError } from 'graphql';
import { FaqSubmissionModel, type IFaqSubmission, type FaqSubmissionStatus } from './faqSubmission.model';
import { sendEmail } from '@services/email/email.service';
import { settingsService } from '@modules/platform/settings/settings.service';
import { getUrlConfigs } from '@config/url-configs';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { logs } from '@observability/log';
import { announceFaqSubmission } from './faqSubmission.slack';
import { email, filled, maxLen, minLen, obj, shape, str, summaryOf } from '@utils/zod-fields';

// `loose`: keys beyond these ride through untouched, as they always have.
const submitSchema = obj(
  shape(
    {
      question: str(z.string().check(filled('Question is required'), minLen(5), maxLen(2000)), {
        required: 'Question is required',
      }),
      email: str(z.string().check(email('Invalid email'), maxLen(160)).nullable().optional()),
      super_category_slug: str(z.string().check(maxLen(80)).nullable().optional()),
    },
    { loose: true }
  )
);

const toPub = (f: IFaqSubmission) => ({
  id: String(f._id),
  question: f.question,
  email: f.email ?? null,
  super_category_slug: f.super_category_slug ?? null,
  status: f.status,
  converted_faq_id: f.converted_faq_id ? String(f.converted_faq_id) : null,
  created_at: f.created_at.toISOString(),
  updated_at: f.updated_at.toISOString(),
});

/** Allowlists for the shared table engine (faqSubmissionsTable — DUNCIT TABLE CONTRACT v1). */
const FAQ_SUBMISSION_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['question', 'email', 'super_category_slug'],
  sortFields: {
    question: 'question',
    email: 'email',
    super_category_slug: 'super_category_slug',
    status: 'status',
    created_at: 'created_at',
  },
  filterFields: {
    question: { type: 'string' },
    email: { type: 'string' },
    status: { type: 'enum' },
    super_category_slug: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const faqSubmissionService = {
  async list(status?: FaqSubmissionStatus) {
    const q: any = {};
    if (status) q.status = status;
    const docs = await FaqSubmissionModel.find(q).sort({ created_at: -1 }).exec();
    return docs.map(toPub);
  },

  /** Server-side table page (search/filter/sort/paginate) for faqSubmissionsTable. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IFaqSubmission>(
      FaqSubmissionModel,
      {},
      input,
      FAQ_SUBMISSION_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async submit(input: { question: string; email?: string | null; super_category_slug?: string | null }) {
    const parsed = await submitSchema.safeParseAsync(input);
    if (!parsed.success) {
      throw new GraphQLError(summaryOf(parsed.error) || 'Invalid input', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    const payload = parsed.data;
    const doc = await FaqSubmissionModel.create({
      question: payload.question,
      email: payload.email || null,
      super_category_slug: payload.super_category_slug || null,
    });
    announceFaqSubmission(doc);
    if (payload.email) {
      try {
        const branding = await settingsService.getBranding();
        const urlConfigs = await getUrlConfigs();
        await sendEmail({
          to: payload.email,
          subject: `We received your question — ${branding?.app_name || 'Duncit'}`,
          template: 'faq-received',
          category: 'support',
          vars: {
            question: payload.question,
            app_name: branding?.app_name || 'Duncit',
            logo_url: branding?.logo_url || 'https://duncit.com/duncit-logo.svg',
            support_email: branding?.support_email || urlConfigs.supportEmail,
          },
        });
      } catch (e) {
        logs.server.warn('faqSubmission', 'submit', {
          error: e,
          msg: 'faq submission ack email failed',
          email: payload.email,
        });
      }
    }
    return { ok: true, message: 'Thanks! We will look into your question.' };
  },

  async setStatus(id: string, status: FaqSubmissionStatus, converted_faq_id?: string | null) {
    const doc = await FaqSubmissionModel.findByIdAndUpdate(
      id,
      {
        $set: {
          status,
          converted_faq_id: converted_faq_id || null,
        },
      },
      { new: true }
    );
    if (!doc) throw new GraphQLError('FAQ submission not found', { extensions: { code: 'NOT_FOUND' } });
    return toPub(doc);
  },
};
