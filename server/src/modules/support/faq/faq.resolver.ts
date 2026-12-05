import { faqService } from './faq.service';
import { faqSubmissionService } from './faqSubmission.service';
import { CategoryModel } from '@modules/pods/category/category.model';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { requireHuman } from '@modules/platform/captcha/captcha.guard';
import { assertFeatureEnabled, isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { SUPPORT_FLAG } from '@modules/platform/settings/featureFlagKeys';

// FAQs are authored from the Support portal, so its managers write them
// alongside the admins who still hold every platform key. The submission
// queue is gated the same way rather than by the Website portal's role: a
// submission is only ever resolved by writing the FAQ it asks for, and that
// screen has always been Support's.
const FAQ_RW = ['SUPER_ADMIN', 'CITY_ADMIN', 'SUPPORT_MANAGER'];

const toCatPub = (c: any) => ({
  id: String(c._id),
  name: c.name,
  slug: c.slug,
  icon: c.icon || '',
  description: c.description || '',
  media: c.media || [],
  level: c.level,
  parent_id: c.parent_id ? String(c.parent_id) : null,
  is_active: c.is_active,
  is_system: c.is_system,
  sort_order: c.sort_order,
  created_at: c.created_at.toISOString(),
  updated_at: c.updated_at.toISOString(),
});

export const faqResolvers = {
  Faq: {
    super_category: async (parent: any) => {
      if (!parent.super_category_id) return null;
      const c = await CategoryModel.findById(parent.super_category_id);
      return c ? toCatPub(c) : null;
    },
  },
  FaqGroup: {
    super_category: (parent: any) => (parent.super_category ? toCatPub(parent.super_category) : null),
  },
  Query: {
    faqs: (_p: unknown, args: { filter?: any }) => faqService.list(args.filter),
    faqsTable: (_p: unknown, args: { query?: any }) => faqService.table(args.query),
    faq: (_p: unknown, args: { faq_doc_id: string }) => faqService.getById(args.faq_doc_id),
    // Off, the lists answer empty rather than refuse: a refusal on a [T!]!
    // root takes every sibling field in the page's query down with it.
    publicFaqGroups: async () =>
      (await isFeatureEnabled(SUPPORT_FLAG.FAQ)) ? faqService.publicGroups() : [],
    publicPartnerFaqs: async (_p: unknown, args: { topic?: any }) =>
      (await isFeatureEnabled(SUPPORT_FLAG.FAQ)) ? faqService.publicPartnerFaqs(args.topic) : [],
    faqSubmissions: (_p: unknown, args: { status?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, FAQ_RW);
      return faqSubmissionService.list(args.status);
    },
    faqSubmissionsTable: (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, FAQ_RW);
      return faqSubmissionService.table(args.query);
    },
  },
  Mutation: {
    createFaq: (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, FAQ_RW);
      return faqService.create(args.input);
    },
    updateFaq: (_p: unknown, args: { faq_doc_id: string; input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, FAQ_RW);
      return faqService.update(args.faq_doc_id, args.input);
    },
    deleteFaq: (_p: unknown, args: { faq_doc_id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, FAQ_RW);
      return faqService.remove(args.faq_doc_id);
    },
    submitFaqQuestion: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      await assertFeatureEnabled(SUPPORT_FLAG.FAQ);
      requireHuman(ctx, args.input);
      return faqSubmissionService.submit(args.input);
    },
    updateFaqSubmissionStatus: (
      _p: unknown,
      args: { faq_submission_id: string; status: any; converted_faq_id?: string | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, FAQ_RW);
      return faqSubmissionService.setStatus(args.faq_submission_id, args.status, args.converted_faq_id);
    },
  },
};
