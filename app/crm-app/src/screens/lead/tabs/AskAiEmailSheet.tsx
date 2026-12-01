import type { LeadKind } from '@/features/leads/leadKinds';
import type { ActionRef } from './AskAiActions';
import { EmailComposeModal } from './contacts/EmailComposeModal';

interface Props {
  kind: LeadKind;
  id: string;
  leadName: string;
  /** The first email on the lead, when the draft names nobody. */
  leadEmail: string | null;
  /** The lead's values by slug, for the composer's templates. */
  leadValues?: Readonly<Record<string, string>>;
  /** The email proposal under review; closed while null. */
  proposal: ActionRef | null;
  onClose: () => void;
  onResult: (message: string, ok: boolean) => void;
}

/**
 * An Ask AI email draft in the lead's own composer: it opens in rich text with
 * the assistant's formatting, the agent edits it (or picks a template) and
 * sends it exactly as if written by hand.
 */
export function AskAiEmailSheet({
  kind,
  id,
  leadName,
  leadEmail,
  leadValues,
  proposal,
  onClose,
  onResult,
}: Readonly<Props>) {
  if (!proposal) return null;
  const { action, messageId, index } = proposal;
  return (
    <EmailComposeModal
      kind={kind}
      id={id}
      target={{ displayName: leadName, email: action.to || leadEmail }}
      leadValues={leadValues}
      written={{
        about: `ask-ai:${messageId}:${index}`,
        subject: action.subject,
        bodyHtml: action.body_html,
      }}
      onClose={onClose}
      onResult={onResult}
    />
  );
}
