import { resolveCampaign, sendExtras } from '@modules/crm/marketing/waCampaign.template';
import { isWhatsappDestination } from '@utils/phone';
import { WaPreferenceModel } from '../waPreference.model';
import { renderPreview, type MessagePreview } from './delivery.preview';
import type { CheckLevel } from './delivery.health';

/**
 * Everything a test send would be refused for, asked BEFORE anything is sent
 * or billed: the campaign and its template, the number, the person's opt-outs,
 * the values the template needs, and what the message would look like and
 * cost. It reads and decides; it never sends.
 *
 * The parameter, media and link checks are the send's own (`sendExtras`), so
 * the pre-check can never pass a message the send would then refuse.
 */

export interface PreflightInput {
  wa_campaign_name: string;
  destination: string;
  template_params?: readonly string[] | null;
  media?: { url: string; filename: string } | null;
  buttons?: readonly { index: number; value: string }[] | null;
}

export interface PreflightCheck {
  key: string;
  level: CheckLevel;
  /** The sentence a person reads; empty when the check passed. */
  detail: string;
}

const digits = (value: string) => value.replaceAll(/\D/g, '');

async function optedOutOf(destination: string): Promise<string[]> {
  const row = await WaPreferenceModel.findOne({ destination }).select('opted_out').lean();
  return row?.opted_out ?? [];
}

type Resolved = Awaited<ReturnType<typeof resolveCampaign>>;
type Check = [level: CheckLevel, detail?: string];

/** Whether AiSensy has the campaign and it is live. */
function campaignCheck(resolved: Resolved): Check {
  if (!resolved.readable) return ['WARN', 'AiSensy Project API could not be read, so the campaign and template cannot be checked'];
  if (!resolved.known) return ['FAIL', 'AiSensy has no campaign with that name'];
  if (resolved.status && resolved.status !== 'LIVE') return ['FAIL', `The campaign is ${resolved.status}, not LIVE`];
  return ['OK'];
}

/** Whether the campaign's template is approved, with Meta's reason when it was rejected. */
function templateCheck(template: NonNullable<Resolved['template']>): Check {
  if (template.status === 'APPROVED') return ['OK'];
  const reason = template.rejected_reason ? `: ${template.rejected_reason}` : '';
  return ['FAIL', `The template is ${template.status || 'not approved'}${reason}`];
}

/** Whether the values fill the template exactly as the send itself would demand. */
function paramsCheck(resolved: Resolved, params: string[], input: PreflightInput): Check {
  if (params.some((value) => !value)) return ['FAIL', 'Fill every template parameter'];
  try {
    sendExtras(resolved, { template_params: params, media: input.media, buttons: input.buttons });
    return ['OK'];
  } catch (error) {
    return ['FAIL', error instanceof Error ? error.message : 'The values do not match the template'];
  }
}

export async function testPreflight(input: PreflightInput) {
  const destination = digits(input.destination ?? '');
  const params = (input.template_params ?? []).map((value) => String(value ?? '').trim());
  const resolved = await resolveCampaign(String(input.wa_campaign_name ?? '').trim());
  const checks: PreflightCheck[] = [];
  const add = (key: string, [level, detail = '']: Check) => checks.push({ key, level, detail });

  add('CAMPAIGN', campaignCheck(resolved));
  const template = resolved.template;
  if (template) add('TEMPLATE_APPROVED', templateCheck(template));
  const validNumber = isWhatsappDestination(destination);
  add('NUMBER', validNumber ? ['OK'] : ['FAIL', 'Enter the country code and number, digits only']);
  const optedOut = destination ? await optedOutOf(destination) : [];
  add('CONSENT', optedOut.length ? ['WARN', `This number has switched off: ${optedOut.join(', ')}`] : ['OK']);
  add('PARAMS', paramsCheck(resolved, params, input));

  const preview: MessagePreview | null = template
    ? renderPreview(template, {
        params,
        media_url: input.media?.url || resolved.media?.url || '',
        button_values: input.buttons ?? [],
      })
    : null;
  return {
    ok: !checks.some((check) => check.level === 'FAIL'),
    checks,
    template_name: resolved.template_name,
    template_status: template?.status ?? '',
    template_category: resolved.template_category,
    campaign_status: resolved.status,
    estimated_cost: resolved.msg_rate,
    preview,
  };
}
