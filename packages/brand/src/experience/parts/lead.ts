import type { GraphqlErrorLike } from '@duncit/captcha';
import { callGraphql } from '../api';
import type { Stage } from '../stage';
import type { Answers } from './fields';

const SUBMIT_LEAD =
  'mutation SubmitWebsiteCampaignLead($input: WebsiteCampaignLeadInput!) { submitWebsiteCampaignLead(input: $input) { ok message } }';

interface LeadResponse {
  submitWebsiteCampaignLead?: { ok: boolean; message: string } | null;
}

interface LeadError extends GraphqlErrorLike {
  extensions?: { code?: unknown; issues?: { message?: string }[] } | null;
}

/** Why a form was not taken. `errors` is what the captcha reads to see whether it was the reason. */
export class LeadRefused extends Error {
  readonly errors: readonly LeadError[];

  constructor(message: string, errors: readonly LeadError[]) {
    super(message);
    this.errors = errors;
  }
}

const UTM = ['utm_source', 'utm_medium', 'utm_campaign'] as const;

/** The tags the visitor arrived with, so a lead says which post or mail it came from. */
export function utmFrom(search: string): Partial<Record<(typeof UTM)[number], string>> {
  const params = new URLSearchParams(search);
  return Object.fromEntries(UTM.flatMap((key) => (params.get(key) ? [[key, params.get(key)]] : [])));
}

/** The server's own words about what is wrong: the field's when it names one. */
const reasonOf = (errors: readonly LeadError[], fallback: string): string => {
  const first = errors.at(0);
  return first?.extensions?.issues?.at(0)?.message || first?.message || fallback;
};

/** Sends one form. Throws `LeadRefused` with words worth showing when it is not taken. */
export async function sendLead(stage: Stage, answers: Answers, captcha: Readonly<Record<string, string>>): Promise<void> {
  const { item, settings, variant, path } = stage;
  const input = {
    campaign_id: item.entity_id,
    component_id: item.component_id,
    variant,
    site: settings.site,
    path,
    device: stage.device(),
    // A field that was left empty is not sent: an empty phone number is not a phone number.
    ...Object.fromEntries(Object.entries(answers).filter(([, value]) => value !== '')),
    consent: true,
    ...utmFrom(globalThis.location.search),
    ...captcha,
  };
  const { data, errors } = await callGraphql<LeadResponse>(settings, SUBMIT_LEAD, { input });
  if (data?.submitWebsiteCampaignLead?.ok) return;
  const refused: readonly LeadError[] = errors ?? [];
  throw new LeadRefused(reasonOf(refused, data?.submitWebsiteCampaignLead?.message || settings.copy.formFailed), refused);
}
