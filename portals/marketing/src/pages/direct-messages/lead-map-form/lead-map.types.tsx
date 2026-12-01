import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { SocialChatLeadType } from '../../inbox-page/dm.queries';
import type { MapSocialConversationInput, SocialChatLeadOption } from '../queries';

export interface LeadMapValues {
  /** '' for every kind of lead. */
  type: SocialChatLeadType | '';
  lead: SocialChatLeadOption | null;
  update_social: boolean;
}

export const blankLeadMap = (): LeadMapValues => ({ type: '', lead: null, update_social: true });

/** A lead must be picked from the list; the server checks it exists. */
export const leadMapSchema = (t: Translate) =>
  z.object({
    type: z.enum(['', 'VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'WA_LEAD']),
    lead: z
      .custom<SocialChatLeadOption | null>()
      .refine((lead) => lead !== null, t('marketing.chats.leadRequired')),
    update_social: z.boolean(),
  });

export type LeadMapInput = Omit<MapSocialConversationInput, 'conversation_id'>;

/** What is sent; null while no lead is picked. */
export const leadMapInput = ({ lead, update_social }: LeadMapValues): LeadMapInput | null => (lead ? { type: lead.type, lead_id: lead.lead_id, update_social } : null);

export interface LeadMapFormProps {
  conversationId: string;
  /** The person's handle as the form names it: what goes on the lead. */
  person: string;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (input: LeadMapInput) => Promise<void>;
}
