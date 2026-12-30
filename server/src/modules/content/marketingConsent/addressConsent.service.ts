import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { MailPreferenceModel } from '@modules/content/mailPreference/mailPreference.model';
import { mailPreferenceService } from '@modules/content/mailPreference/mailPreference.service';
import { CONSENT_PROOF_SOURCES, type ConsentProofSource, type PreferenceTrigger } from '@modules/content/mailPreference/preferenceChange';
import { stoppedNumbers } from '@modules/crm/marketing/campaigns/reach/whatsapp.reach';
import { accountNames } from '@modules/crm/marketing/campaigns/campaignNames';
import { WaPreferenceModel } from '@modules/platform/whatsapp/waPreference.model';
import { whatsappPreferenceService } from '@modules/platform/whatsapp/whatsapp.preference.service';
import { isWhatsappDestination } from '@utils/phone';
import { CONSENT_CHANNELS, CONSENT_LOG, type ConsentChannel } from './agreedAddresses';

/**
 * Where one address or number stands on marketing, and a way for the team to
 * write down an answer somebody gave them, with the evidence. A yes can never be
 * written over somebody's own no: only they can turn marketing back on.
 */

const HISTORY = 20;
export const PROOF_LENGTH = { min: 10, max: 500 } as const;

const channel = z.enum(CONSENT_CHANNELS);
const recordSchema = z.object({
  channel,
  address: z.string(),
  agreed: z.boolean(),
  proof_source: z.enum(CONSENT_PROOF_SOURCES),
  proof: z
    .string()
    .trim()
    .min(PROOF_LENGTH.min, `say how you know, in at least ${PROOF_LENGTH.min} characters`)
    .max(PROOF_LENGTH.max, `keep it under ${PROOF_LENGTH.max} characters`),
});

const refuse = (message: string, field: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

/** The address as it is filed: a lower-case email, or a number with its country code and nothing else. */
export function consentAddress(on: ConsentChannel, raw: string): string {
  if (on === 'EMAIL') {
    const email = raw.trim().toLowerCase();
    if (!z.email().safeParse(email).success) throw refuse('address: enter a valid email address', 'address');
    return email;
  }
  const number = raw.replace(/[\s()+-]/g, '');
  if (!isWhatsappDestination(number)) throw refuse('address: enter a WhatsApp number with its country code, such as 919876543210', 'address');
  return number;
}

interface LogRow {
  enabled: boolean;
  trigger?: PreferenceTrigger | '';
  source?: string | null;
  wording?: string;
  proof_source?: ConsentProofSource | '';
  proof?: string;
  recorded_by?: string;
  created_at: Date;
}

const PREFERENCE = { EMAIL: MailPreferenceModel, WHATSAPP: WaPreferenceModel } as const;

/** Whether they asked to stop, and whether the CRM flagged the number "do not campaign". */
async function stops(on: ConsentChannel, address: string) {
  const { field } = CONSENT_LOG[on];
  const [preference, flagged] = await Promise.all([
    (PREFERENCE[on] as typeof MailPreferenceModel).findOne({ [field]: address }).select('opted_out').lean<{ opted_out?: string[] }>(),
    on === 'WHATSAPP' ? stoppedNumbers([address]) : new Set<string>(),
  ]);
  return { opted_out: preference?.opted_out?.includes('marketing') ?? false, do_not_campaign: flagged.has(address) };
}

async function read(on: ConsentChannel, address: string) {
  const { model, field } = CONSENT_LOG[on];
  const [stopped, rows] = await Promise.all([
    stops(on, address),
    (model as typeof CONSENT_LOG.EMAIL.model)
      .find({ [field]: address, category: 'marketing' })
      .sort({ created_at: -1, _id: -1 })
      .limit(HISTORY)
      .lean<LogRow[]>(),
  ]);
  const names = await accountNames(rows.map((row) => row.recorded_by ?? '').filter(Boolean));
  return {
    channel: on,
    address,
    agreed: !stopped.opted_out && !stopped.do_not_campaign && rows[0]?.enabled === true,
    ...stopped,
    history: rows.map((row) => ({
      agreed: row.enabled,
      trigger: row.trigger ?? '',
      source: row.source ?? '',
      wording: row.wording ?? '',
      proof_source: row.proof_source || null,
      proof: row.proof ?? '',
      recorded_by_name: names.get(row.recorded_by ?? '') ?? '',
      created_at: row.created_at.toISOString(),
    })),
  };
}

export const addressConsentService = {
  lookup: (on: ConsentChannel, raw: string) => read(on, consentAddress(on, raw)),

  async record(input: unknown, recordedBy: string) {
    const parsed = recordSchema.safeParse(input);
    if (!parsed.success) {
      const { path, message } = parsed.error.issues[0];
      const field = path.join('.') || 'input';
      throw refuse(`${field}: ${message}`, field);
    }
    const { channel: on, agreed, proof_source, proof } = parsed.data;
    const address = consentAddress(on, parsed.data.address);
    const stopped = await stops(on, address);
    if (agreed && (stopped.opted_out || stopped.do_not_campaign)) {
      throw refuse('address: they asked not to get marketing. Only they can turn it back on.', 'address');
    }
    const record = { proof_source, proof, recorded_by: recordedBy };
    if (on === 'EMAIL') await mailPreferenceService.apply(address, ['marketing'], agreed, { trigger: 'TEAM_RECORDED', confirm: false, record });
    else await whatsappPreferenceService.record(address, agreed, record);
    return read(on, address);
  },
};
