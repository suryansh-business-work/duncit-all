import type { ResultOf } from '@graphql-typed-document-node/core';

import type { CrmAppUserLeadDocument } from '@/graphql/userLeads';

/** The lead page's rules, shared with the portal: who may be written to, and what one save sends. */
export {
  toWaLeadEditInput as toEditInput,
  toWaLeadEditValues as toEditValues,
} from '@duncit/forms/schemas';
export { isWaOptedOut as isOptedOut } from '@duncit/utils';

export type LeadDetail = NonNullable<ResultOf<typeof CrmAppUserLeadDocument>['waUserLead']>;

/** A person's tags first, then AI's that no one set by hand. */
export function leadTags(lead: { tags: readonly string[]; ai_tags: readonly string[] }) {
  const own = new Set(lead.tags.map((tag) => tag.toLowerCase()));
  return [
    ...lead.tags.map((label) => ({ key: `own-${label}`, label, ai: false })),
    ...lead.ai_tags
      .filter((tag) => !own.has(tag.toLowerCase()))
      .map((label) => ({ key: `ai-${label}`, label, ai: true })),
  ];
}
