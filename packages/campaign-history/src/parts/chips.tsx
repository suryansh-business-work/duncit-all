import { Chip, type ChipProps } from '@mui/material';
import {
  campaignOutcome,
  campaignRecipientStatusView,
  campaignStateView,
  type CampaignChannel,
  type CampaignCodeView,
  type CampaignRecipientLike,
  type CampaignRecipientStatus,
  type CampaignState,
} from '@duncit/utils';
import { useTranslation } from '../i18n';

type Look = Omit<ChipProps, 'color' | 'label'>;

/** A code as a small chip: the word says it, the colour only repeats it. */
function CodeChip({ view, ...props }: Readonly<Look & { view: CampaignCodeView }>) {
  const { t } = useTranslation();
  return <Chip size="small" color={view.tone} label={t(view.labelKey)} {...props} />;
}

/** Where a campaign is: draft, going out, sent… */
export function StateChip({ state, ...props }: Readonly<Look & { state: CampaignState }>) {
  return <CodeChip view={campaignStateView(state)} {...props} />;
}

/** Where one person of a campaign is: waiting, sent, left out… */
export function RecipientStatusChip({ status, ...props }: Readonly<Look & { status: CampaignRecipientStatus }>) {
  return <CodeChip view={campaignRecipientStatusView(status)} {...props} />;
}

/** The furthest one person got with a campaign; nothing when they did nothing with it. */
export function OutcomeChip({ recipient, channel, ...props }: Readonly<Look & { recipient: CampaignRecipientLike; channel: CampaignChannel }>) {
  const view = campaignOutcome(recipient, channel);
  return view && <CodeChip view={view} variant="outlined" {...props} />;
}
