import { z } from 'zod';
import { fallbackT, type Translate } from '@duncit/shell';
import type { CrmLeadType } from '../../leads-shared/types';
import { MOVE_LIMITS } from '../copy';
import type { CrmLeadMoveInput } from '../queries';

/** What the form holds: '' in To until a type is picked. */
export interface MoveLeadsFormValues {
  from: CrmLeadType;
  to: CrmLeadType | '';
  reason: string;
}

/** What a valid form hands over. */
export interface MoveLeadsSubmit {
  from: CrmLeadType;
  to: CrmLeadType;
  reason: string;
}

const LEAD_TYPE_VALUES = ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD'] as const;

export const blankMoveLeadsValues = (): MoveLeadsFormValues => ({ from: 'VENUE_LEAD', to: '', reason: '' });

/** The server's own rules (moveCrmLeads): a real type each way, never the same one, a short reason. */
export const moveLeadsSchema = (t: Translate = fallbackT) =>
  z
    .object({
      from: z.enum(LEAD_TYPE_VALUES),
      to: z.enum(LEAD_TYPE_VALUES, { error: t('marketing.moveLeads.toRequired') }),
      reason: z
        .string()
        .trim()
        .max(MOVE_LIMITS.reason, t('marketing.moveLeads.reasonTooLong', { vars: { max: String(MOVE_LIMITS.reason) } })),
    })
    .refine((values) => values.from !== values.to, { path: ['to'], message: t('marketing.moveLeads.sameType') });

/** The mutation input for the ticked leads; a blank reason is sent as none. */
export const toMoveInput = (values: MoveLeadsSubmit, leadIds: readonly string[]): CrmLeadMoveInput => ({
  from: values.from,
  to: values.to,
  lead_ids: [...leadIds],
  reason: values.reason.trim() || null,
});

export interface MoveLeadsFormProps {
  busy: boolean;
  /** How many leads are ticked in the list below; the form cannot submit with none. */
  selectedCount: number;
  /** Called with every change of From, so the list shows that type's leads. */
  onFromChange: (from: CrmLeadType) => void;
  onSubmit: (values: MoveLeadsSubmit) => void;
}
