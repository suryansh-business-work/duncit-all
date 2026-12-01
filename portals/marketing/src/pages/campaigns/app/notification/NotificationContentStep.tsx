import type { Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { APP_LIMITS } from '../app-rules';
import PictureField from '../parts/PictureField';
import WriteAndLook from '../parts/WriteAndLook';
import TrackingNote from '../wizard/TrackingNote';
import type { NotificationCampaignValues } from './notification-campaign-form/notification-campaign.types';
import NotificationPreview from './NotificationPreview';
import SendTest from './SendTest';

interface Props {
  control: Control<NotificationCampaignValues>;
  values: NotificationCampaignValues;
  /** Whether what is written can be sent; what cannot is said on its field. */
  onCheck: () => Promise<boolean>;
}

/** What a notification says, with how it looks beside it. */
export default function NotificationContentStep({ control, values, onCheck }: Readonly<Props>) {
  const { t } = useTranslation();
  const { titleMin, titleMax, bodyMin, bodyMax, urlMax } = APP_LIMITS;

  return (
    <WriteAndLook preview={<NotificationPreview content={values} devices={values.devices} />}>
      <SectionCard title={t('marketing.campaigns.notification.content')}>
        <Stack spacing={2}>
          <RhfTextField
            control={control}
            name="title"
            required
            label={t('shell.common.title')}
            hint={t('marketing.campaigns.app.length', { vars: { min: titleMin, max: titleMax } })}
            slotProps={{ htmlInput: { maxLength: titleMax } }}
          />
          <RhfTextField
            control={control}
            name="body"
            required
            multiline
            minRows={3}
            label={t('marketing.campaigns.notification.message')}
            hint={t('marketing.campaigns.app.length', { vars: { min: bodyMin, max: bodyMax } })}
            slotProps={{ htmlInput: { maxLength: bodyMax } }}
          />
          <PictureField control={control} name="image_url" folder="/notifications" label={t('marketing.campaigns.app.picture')} hint={t('marketing.campaigns.notification.pictureHint')} />
          <RhfTextField control={control} name="link_url" label={t('marketing.campaigns.links.url')} hint={t('marketing.campaigns.app.linkHint')} slotProps={{ htmlInput: { maxLength: urlMax } }} />
          <TrackingNote channel="NOTIFICATION" />
          <RhfSwitch control={control} name="silent" label={t('marketing.campaigns.notification.silent')} hint={t('marketing.campaigns.notification.silentHint')} />
          <SendTest content={values} onCheck={onCheck} />
        </Stack>
      </SectionCard>
    </WriteAndLook>
  );
}
