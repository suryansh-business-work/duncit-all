import { onboardingEngine } from './onboardingEngine';

/**
 * What each catalogued endpoint does, as one table. The REST router serves
 * these and the portals' Test API runs the read-only ones — the same function
 * either way, so a test proves what a partner will get.
 */

export type ApiArgs = Record<string, unknown>;
type Handler = (args: ApiArgs) => Promise<unknown>;

const opt = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
const req = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export const ONBOARDING_API_HANDLERS: Record<string, Handler> = {
  types: async () => ({ types: onboardingEngine.kinds() }),
  categories: async (args) => ({ categories: await onboardingEngine.categories(opt(args.parent_id)) }),
  survey: async (args) => ({
    survey: await onboardingEngine.survey(args.kind, {
      super_category_id: opt(args.super_category_id),
      category_id: opt(args.category_id),
      sub_category_id: opt(args.sub_category_id),
    }),
  }),
  settings: async () => onboardingEngine.settings(),
  dates: async (args) => ({ dates: await onboardingEngine.dates(args.kind) }),
  slots: async (args) => ({ slots: await onboardingEngine.slots(args.kind, args.date) }),
  email_code: async (args) => onboardingEngine.requestEmailCode({ name: req(args.name), email: req(args.email) }, 'API'),
  email_verify: async (args) => onboardingEngine.verifyEmailCode({ email: req(args.email), code: req(args.code) }),
  book: async (args) => onboardingEngine.book(args, 'API'),
  status: async (args) => ({ applications: await onboardingEngine.statusByEmailProof(req(args.email_token)) }),
  reschedule: async (args) => ({
    status: await onboardingEngine.reschedule({ emailToken: req(args.email_token) }, args.kind, req(args.requested_at), opt(args.reason)),
  }),
  cancel: async (args) => ({ status: await onboardingEngine.cancel({ emailToken: req(args.email_token) }, args.kind, opt(args.reason)) }),
};
