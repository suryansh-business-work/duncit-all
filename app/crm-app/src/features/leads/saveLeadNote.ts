import { trackMessageLogged } from '@/features/analytics/crmEvents';
import type { LeadKind } from '@/features/leads/leadKinds';
import { noteToHtml } from '@/forms/note';
import { CrmAppAddNoteDocument } from '@/graphql/leads';
import { gqlRequest } from '@/services/graphql.client';

/**
 * A note on the lead's timeline — the same manual log the portal writes, with
 * its history and permissions. Used by Add note and by the post-call screen.
 */
export async function saveLeadNote(
  kind: LeadKind,
  id: string,
  body: string,
  summary = '',
): Promise<void> {
  await gqlRequest(CrmAppAddNoteDocument, {
    input: {
      entity_type: kind,
      entity_id: id,
      summary: summary || null,
      body_html: noteToHtml(body),
      body_text: body,
    },
  });
  trackMessageLogged(kind, id, 'note');
}
