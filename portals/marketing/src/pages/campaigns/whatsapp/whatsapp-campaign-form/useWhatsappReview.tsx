import { Link } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { T } from '../../labels';
import type { CampaignSettings } from '../../settings/queries';
import type { AudienceGate } from '../../wizard/audience/useAudienceGate';
import type { ReviewRow } from '../../wizard/ReviewStep';
import { useReviewBasics } from '../../wizard/useReviewBasics';
import { useCampaignNumbers } from '../../rates';
import type { AisensyCampaign, AisensyTemplate } from '../communications';
import { costNote, isBlocked, shortText } from '../cost/cost-copy';
import { useMoney } from '../cost/useMoney';
import { isPriced, type WhatsappCost } from '../cost/useWhatsappCost';
import type { MessageRules } from '../message/useAisensy';
import { buttonLabel, categoryLabel, unnamedText } from '../whatsapp-copy';
import { takesPage, type WhatsappCampaignValues } from './whatsapp-campaign.types';

const perMinute = (settings: CampaignSettings): number => settings.whatsapp_per_minute;

interface Args {
  values: WhatsappCampaignValues;
  gate: AudienceGate;
  campaign: AisensyCampaign | null;
  template: AisensyTemplate | null;
  rules: MessageRules;
  cost: WhatsappCost;
}

/** What each value and each button of the message was filled with. A button nobody can name is in the preview only. */
function filledRows(t: T, values: WhatsappCampaignValues, template: AisensyTemplate | null, rules: MessageRules): ReviewRow[] {
  const params = values.template_params.map(({ value }, row) => ({ label: t('marketingWhatsapp.paramLabel', { vars: { n: `{{${row + 1}}}` } }), value: value || EM_DASH }));
  const buttons = values.buttons.flatMap(({ index, value, url }) => {
    const text = template?.cta_buttons[index]?.text;
    if (!text) return [];
    const page = takesPage(rules.isOurs(values.wa_campaign_name, index), url);
    return [{ label: buttonLabel(t, page, text), value: (page ? url : value) || EM_DASH }];
  });
  return [...params, ...buttons];
}

/** Everything the last step says about a WhatsApp campaign before it goes: what it is, what it costs, and whether it may start. */
export function useWhatsappReview({ values, gate, campaign, template, rules, cost }: Readonly<Args>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { rows, estimates, settings } = useReviewBasics(values, gate, perMinute);
  const { estimate } = cost;
  const money = useMoney(estimate?.currency ?? '');
  const { when, media_url } = values;
  // Until the settings are read the send is held to the wallet, as it is unless somebody turned that off.
  const strict = settings?.whatsapp_block_low_wallet !== false;
  const every = Number(values.repeat_every_days);
  const price = isPriced(estimate) ? money.price(estimate.rate) : EM_DASH;
  const total = isPriced(estimate) ? money.amount(estimate.total) : EM_DASH;

  const message: ReviewRow[] = [
    { label: t('marketing.campaigns.whatsapp.campaign'), value: values.wa_campaign_name || EM_DASH },
    { label: t('marketing.whatsappCampaigns.template'), value: campaign?.template_name || EM_DASH },
    { label: t('marketing.whatsappCampaigns.category'), value: categoryLabel(t, template?.category ?? '') },
    ...filledRows(t, values, template, rules),
    { label: t('marketing.campaigns.whatsapp.unnamed.people'), value: unnamedText(t, values.include_unnamed) },
  ];
  if (media_url) {
    const asset = (
      <Link href={media_url} target="_blank" rel="noreferrer" sx={{ wordBreak: 'break-all' }}>
        {media_url}
      </Link>
    );
    message.push({ label: t('marketingWhatsapp.mediaTitle'), value: asset });
  }
  if (values.audience.kind === 'LIST') {
    const again = every > 0 ? t('marketing.campaigns.whatsapp.everyDays', { count: every, vars: { n: numbers.count(every) } }) : t('marketing.campaigns.whatsapp.once');
    message.push({ label: t('marketing.campaigns.whatsapp.repeatTitle'), value: again });
  }

  const unnamed = gate.check?.unnamed ?? 0;
  if (unnamed > 0) estimates.push({ label: t('marketing.campaigns.check.unnamed'), value: numbers.count(unnamed) });
  const notes = [
    unnamed > 0 ? t('marketing.campaigns.whatsapp.unnamed.note', { count: unnamed, vars: { n: numbers.count(unnamed) } }) : '',
    isPriced(estimate) ? costNote(t, total) : '',
  ];

  return {
    rows: [...rows, ...message],
    estimates: [...estimates, { label: t('marketing.campaigns.whatsapp.cost.perMessage'), value: price }, { label: t('marketing.campaigns.whatsapp.cost.total'), value: total }],
    /** Campaign Settings stop a send the wallet cannot pay for. */
    strict,
    /** Why it may not start now, or nothing. */
    blocked: estimate && isBlocked(estimate, when, strict) ? shortText(t, estimate, money, when, strict) : null,
    /** How many of them have no name, and what it costs, for the question before it is sent. */
    note: notes.filter(Boolean).join(' ') || undefined,
  };
}
