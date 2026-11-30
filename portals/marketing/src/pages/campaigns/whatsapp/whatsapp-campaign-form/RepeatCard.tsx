import type { Control } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { REPEAT_MAX, type WhatsappCampaignValues } from './whatsapp-campaign.types';

/** A campaign to a saved list can go out again to whoever is on it then; each run is paid for at that day's rate. */
export default function RepeatCard({ control }: Readonly<{ control: Control<WhatsappCampaignValues> }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.campaigns.whatsapp.repeatTitle')} subtitle={t('marketing.campaigns.whatsapp.repeatText')}>
      <RhfTextField
        control={control}
        name="repeat_every_days"
        type="number"
        label={t('marketing.whatsappCampaigns.repeatEveryDays')}
        hint={t('marketing.whatsappCampaigns.repeatEveryDaysHint')}
        slotProps={{ htmlInput: { min: 0, max: REPEAT_MAX, step: 1 } }}
      />
    </SectionCard>
  );
}
