import type { Control, UseFormSetValue } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { APP_LIMITS } from '../app-rules';
import WriteAndLook from '../parts/WriteAndLook';
import TrackingNote from '../wizard/TrackingNote';
import type { StatusCampaignValues } from './status-campaign-form/status-campaign.types';
import StatusMediaField from './StatusMediaField';
import StatusPreview from './StatusPreview';

interface Props {
  control: Control<StatusCampaignValues>;
  values: StatusCampaignValues;
  setValue: UseFormSetValue<StatusCampaignValues>;
}

/** What a status shows, with how it looks beside it. */
export default function StatusContentStep({ control, values, setValue }: Readonly<Props>) {
  const { t } = useTranslation();
  const { captionMax, urlMax } = APP_LIMITS;

  return (
    <WriteAndLook preview={<StatusPreview content={values} />}>
      <SectionCard title={t('marketing.campaigns.status.content')}>
        <Stack spacing={2}>
          <StatusMediaField control={control} setValue={setValue} />
          <RhfTextField
            control={control}
            name="caption"
            multiline
            minRows={2}
            label={t('marketing.status.caption')}
            hint={t('marketing.campaigns.status.captionHint', { vars: { max: captionMax } })}
            slotProps={{ htmlInput: { maxLength: captionMax } }}
          />
          <RhfTextField control={control} name="link_url" label={t('marketing.status.link')} hint={t('marketing.campaigns.status.linkHint')} slotProps={{ htmlInput: { maxLength: urlMax } }} />
          <TrackingNote channel="STATUS" />
        </Stack>
      </SectionCard>
    </WriteAndLook>
  );
}
