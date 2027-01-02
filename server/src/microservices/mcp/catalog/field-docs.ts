import { AI_LIMIT_DOCS } from './docs/ai-limits.docs';
import { AUDIENCE_CONTACT_DOCS } from './docs/audience-contacts.docs';
import { CLICKSTREAM_DOCS } from './docs/clickstream.docs';
import { BRANDING_DOCS } from './docs/branding.docs';
import { CAMPAIGN_APP_DOCS } from './docs/campaigns-app.docs';
import { CAMPAIGN_SOCIAL_DOCS } from './docs/campaigns-social.docs';
import { CAMPAIGN_WHATSAPP_DOCS } from './docs/campaigns-whatsapp.docs';
import { CAMPAIGN_DOCS } from './docs/campaigns.docs';
import { COMMISSION_OFFER_DOCS } from './docs/commission-offers.docs';
import { TIMED_OFFER_DOCS } from './docs/timed-offers.docs';
import { COIN_PAYOUT_CONVERSION_DOCS } from './docs/coin-payout-conversions.docs';
import { COMPETITOR_DOCS } from './docs/competitors.docs';
import { CRM_LEAD_FUNNEL_DOCS } from './docs/crm-lead-funnel.docs';
import { CRM_LEADS_DASHBOARD_DOCS } from './docs/crm-leads-dashboard.docs';
import { HOST_MONEY_DOCS } from './docs/host-money.docs';
import { HOST_VENUE_DOCS } from './docs/host-venue.docs';
import { MARKETING_ALERT_DOCS } from './docs/marketing-alerts.docs';
import { MOBILE_APP_DOCS } from './docs/mobile-apps.docs';
import { OPENAI_MODEL_DOCS } from './docs/openai-models.docs';
import { SIGNOZ_DOCS } from './docs/signoz.docs';
import { SCHEDULED_JOB_DOCS } from './docs/scheduled-jobs.docs';
import { SEARCH_ENGINE_DOCS } from './docs/search-engine.docs';
import { FINANCE_DATABASE_DOCS } from './docs/finance-database.docs';
import { POSTGRES_ADMIN_DOCS } from './docs/postgres-admin.docs';
import { SOCIAL_CALENDAR_DOCS } from './docs/social-calendar.docs';
import { SOCIAL_PROFILE_LINKS_DOCS } from './docs/social-profile-links.docs';
import { SHORT_LINK_DOCS } from './docs/short-links.docs';
import { SOCIAL_CHAT_DOCS } from './docs/social-chats.docs';
import { SOCIAL_FOLLOWER_DOCS } from './docs/social-followers.docs';
import { SOCIAL_COMMENT_DOCS } from './docs/social-comments.docs';
import { SOCIAL_BOOST_DOCS } from './docs/social-boost.docs';
import { SOCIAL_POST_INSIGHTS_DOCS } from './docs/social-post-insights.docs';
import { UPLOAD_PART_DOCS } from './docs/upload-parts.docs';
import { WORKFLOW_DOCS } from './docs/workflows.docs';
import { VIDEO_GEN_DOCS } from './docs/video-gen.docs';
import { WEBSITE_EXPERIENCE_DOCS } from './docs/website-experience.docs';
import { WEBSITE_BANNER_DOCS } from './docs/website-banners.docs';
import { STORE_ADMIN_DOCS } from './docs/store.docs';
import { INVENTORY_DOCS } from './docs/inventory.docs';
import { POD_WRITE_DOCS } from './docs/pods-writes.docs';
import { PARTNER_ONBOARDING_DOCS } from './docs/partners-onboarding.docs';
import { ACCESS_FINANCE_HR_DOCS } from './docs/access-finance-hr.docs';
import { WHATSAPP_BOT_DOCS } from './docs/whatsapp-bots.docs';
import { FINANCE_READ_DOCS } from './docs/finance-reads.docs';
import { TUTORIAL_COMMENT_DOCS } from './docs/tutorial-comments.docs';
import { LEARNING_ASK_DOCS } from './docs/learning-ask.docs';
import { LEARNING_DOCS } from './docs/learning.docs';
import { MARKETING_CONSENT_DOCS } from './docs/marketing-consent.docs';
import { LEGAL_REDRESS_DOCS } from './docs/legal-redress.docs';
import { POD_SHOP_POLICY_DOCS } from './docs/pod-shop-policy.docs';
import { META_ADS_DOCS } from './docs/meta-ads.docs';
import { SUPPORT_ITEM_DOCS } from './docs/support-items.docs';
import type { JsonSchema, ToolInputSchema } from './json-schema';
import type { OperationKind } from './risk';

/**
 * What a tool and each of its arguments mean, and the limits a form enforces,
 * where the GraphQL schema does not say it: an Int has no range in GraphQL, an
 * id names no tool it comes from. Merged over the schema derived from GraphQL,
 * so a wrong value is answered by schema-check with the field and the rule —
 * exactly what the console's form would have said — before anything runs.
 *
 * A limit here is the server's own (imported, or held equal by
 * field-docs.unit.test.ts), never a stricter one. The same test proves every
 * documented tool and argument exists, and that the features documented whole
 * leave no argument undescribed.
 */

export interface ArgDoc {
  /** Left out, the GraphQL description stays. */
  text?: string;
  minimum?: number;
  maximum?: number;
  /** 0 on a required text means an empty string is a value: it is not refused as blank. */
  minLength?: number;
  maxLength?: number;
  /** The values the server accepts, where GraphQL types the argument as plain text. */
  enum?: string[];
}

export interface FieldDoc {
  /** What the tool does, over the GraphQL field's own description. */
  summary?: string;
  /** By path: `id`, `input.name`, `input.ids[]` for each item of a list. */
  args?: Readonly<Record<string, string | ArgDoc>>;
}

/** Keyed `QUERY:name` / `MUTATION:name`. */
export type FieldDocs = Readonly<Record<string, FieldDoc>>;

export const FIELD_DOCS: ReadonlyMap<string, FieldDoc> = new Map(
  Object.entries({
    ...AI_LIMIT_DOCS,
    ...AUDIENCE_CONTACT_DOCS,
    ...BRANDING_DOCS,
    ...CAMPAIGN_DOCS,
    ...CAMPAIGN_WHATSAPP_DOCS,
    ...CAMPAIGN_APP_DOCS,
    ...CAMPAIGN_SOCIAL_DOCS,
    ...COMMISSION_OFFER_DOCS,
    ...TIMED_OFFER_DOCS,
    ...COIN_PAYOUT_CONVERSION_DOCS,
    ...COMPETITOR_DOCS,
    ...CRM_LEAD_FUNNEL_DOCS,
    ...CRM_LEADS_DASHBOARD_DOCS,
    ...HOST_MONEY_DOCS,
    ...HOST_VENUE_DOCS,
    ...MARKETING_ALERT_DOCS,
    ...MARKETING_CONSENT_DOCS,
    ...MOBILE_APP_DOCS,
    ...OPENAI_MODEL_DOCS,
    ...SIGNOZ_DOCS,
    ...SCHEDULED_JOB_DOCS,
    ...SEARCH_ENGINE_DOCS,
    ...FINANCE_DATABASE_DOCS,
    ...POSTGRES_ADMIN_DOCS,
    ...SOCIAL_CALENDAR_DOCS,
    ...SOCIAL_PROFILE_LINKS_DOCS,
    ...SHORT_LINK_DOCS,
    ...SOCIAL_CHAT_DOCS,
    ...SOCIAL_FOLLOWER_DOCS,
    ...SOCIAL_COMMENT_DOCS,
    ...SOCIAL_POST_INSIGHTS_DOCS,
    ...SOCIAL_BOOST_DOCS,
    ...META_ADS_DOCS,
    ...SUPPORT_ITEM_DOCS,
    ...UPLOAD_PART_DOCS,
    ...WORKFLOW_DOCS,
    ...CLICKSTREAM_DOCS,
    ...VIDEO_GEN_DOCS,
    ...WEBSITE_EXPERIENCE_DOCS,
    ...WEBSITE_BANNER_DOCS,
    ...STORE_ADMIN_DOCS,
    ...INVENTORY_DOCS,
    ...POD_WRITE_DOCS,
    ...PARTNER_ONBOARDING_DOCS,
    ...ACCESS_FINANCE_HR_DOCS,
    ...WHATSAPP_BOT_DOCS,
    ...FINANCE_READ_DOCS,
    ...TUTORIAL_COMMENT_DOCS,
    ...LEARNING_ASK_DOCS,
    ...LEARNING_DOCS,
    ...LEGAL_REDRESS_DOCS,
    ...POD_SHOP_POLICY_DOCS,
  })
);

export const fieldDocOf = (kind: OperationKind, fieldName: string): FieldDoc | undefined => FIELD_DOCS.get(`${kind}:${fieldName}`);

/** `input.ids[]` → input, ids, [] */
const stepsOf = (path: string): string[] => path.replaceAll('[]', '.[]').split('.');

/** The schema with the doc at the end of `steps`; as it was when they lead nowhere. */
function describeAt(schema: JsonSchema, steps: readonly string[], doc: ArgDoc): JsonSchema {
  const [step, ...rest] = steps;
  if (step === undefined) {
    const { text, ...limits } = doc;
    return { ...schema, ...limits, ...(text ? { description: text } : {}) };
  }
  if (step === '[]') return schema.items ? { ...schema, items: describeAt(schema.items, rest, doc) } : schema;
  const property = schema.properties?.[step];
  return property ? { ...schema, properties: { ...schema.properties, [step]: describeAt(property, rest, doc) } } : schema;
}

/** A tool's schema with its documented arguments described and limited. */
export function withFieldDoc(schema: ToolInputSchema, doc: FieldDoc | undefined): ToolInputSchema {
  let described: JsonSchema = schema;
  for (const [path, arg] of Object.entries(doc?.args ?? {})) {
    described = describeAt(described, stepsOf(path), typeof arg === 'string' ? { text: arg } : arg);
  }
  return { ...schema, ...described, type: 'object', properties: { ...schema.properties, ...described.properties } };
}

/** The documented paths a schema does not have. */
export function missingPaths(schema: JsonSchema, doc: FieldDoc): string[] {
  const at = (from: JsonSchema | undefined, steps: readonly string[]): JsonSchema | undefined => {
    const [step, ...rest] = steps;
    if (step === undefined || !from) return from;
    return at(step === '[]' ? from.items : from.properties?.[step], rest);
  };
  return Object.keys(doc.args ?? {}).filter((path) => !at(schema, stepsOf(path)));
}
