import { TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { T } from '../../labels';
import type { CampaignAudienceCheck } from '../../queries';
import { useCampaignNumbers } from '../../rates';
import { variableLabel } from '../whatsapp-copy';
import { VALUE_MAX } from '../whatsapp-campaign-form/whatsapp-campaign.types';
import { withoutVariable } from './coverage';
import type { UsedVariable } from './variables';

interface Props {
  used: UsedVariable;
  check?: CampaignAudienceCheck | null;
  onType: (fallback: string) => void;
}

/** How many have nothing for it, and what becomes of them. */
function hintText(t: T, missing: number | null, filled: boolean, show: (value: number) => string): string {
  if (missing === null) return t('marketing.campaigns.whatsapp.fallbackHint');
  if (missing === 0) return t('marketing.campaigns.whatsapp.fallbackNobody');
  const options = { count: missing, vars: { n: show(missing) } };
  return filled ? t('marketing.campaigns.whatsapp.fallbackUsed', options) : t('marketing.campaigns.whatsapp.fallbackMissing', options);
}

/** What somebody reads who has nothing for this variable: WhatsApp takes no blank value. */
export default function FallbackField({ used: { name, fallback }, check, onType }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  return (
    <TextField
      fullWidth
      size="small"
      label={t('marketing.campaigns.whatsapp.fallbackFor', { vars: { field: variableLabel(t, name) } })}
      value={fallback}
      onChange={(event) => onType(event.target.value)}
      helperText={hintText(t, withoutVariable(check, name), fallback.trim() !== '', numbers.count)}
      slotProps={{ htmlInput: { maxLength: VALUE_MAX } }}
    />
  );
}
