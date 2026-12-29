import { z } from 'zod';
import type { T } from '../../labels';
import { PROOF_SOURCES, type AskedAddress, type ProofSource, type RecordConsentInput } from '../queries';

export const ANSWERS = ['YES', 'NO'] as const;
/** The server's limits on what shows the answer. */
export const PROOF_LENGTH = { min: 10, max: 500 } as const;

export interface RecordConsentValues {
  answer: (typeof ANSWERS)[number] | '';
  proof_source: ProofSource | '';
  proof: string;
}

export const EMPTY_RECORD: RecordConsentValues = { answer: '', proof_source: '', proof: '' };

/** `blocked`: they asked to stop, so a yes cannot be written down for them. */
export const recordConsentSchema = (t: T, blocked: boolean) => {
  const choose = t('marketing.campaigns.consent.choose');
  const length = t('marketing.campaigns.consent.proofLength', { vars: PROOF_LENGTH });
  return z.object({
    answer: z
      .enum(['', ...ANSWERS])
      .refine((value) => value !== '', choose)
      .refine((value) => !(blocked && value === 'YES'), t('marketing.campaigns.consent.blockedYes')),
    proof_source: z.enum(['', ...PROOF_SOURCES]).refine((value) => value !== '', choose),
    proof: z.string().trim().min(PROOF_LENGTH.min, length).max(PROOF_LENGTH.max, length),
  });
};

export const toRecordInput = (values: RecordConsentValues, asked: AskedAddress): RecordConsentInput => ({
  channel: asked.channel,
  address: asked.address,
  agreed: values.answer === 'YES',
  // The schema has refused an empty source before this is read.
  proof_source: values.proof_source as ProofSource,
  proof: values.proof.trim(),
});
