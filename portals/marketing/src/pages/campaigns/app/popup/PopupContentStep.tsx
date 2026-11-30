import type { Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { APP_LIMITS } from '../app-rules';
import PictureField from '../parts/PictureField';
import WriteAndLook from '../parts/WriteAndLook';
import TrackingNote from '../wizard/TrackingNote';
import type { PopupCampaignValues } from './popup-campaign-form/popup-campaign.types';
import PopupPreview from './PopupPreview';

interface Props {
  control: Control<PopupCampaignValues>;
  values: PopupCampaignValues;
}

/** What a popup shows, with how it looks beside it. */
export default function PopupContentStep({ control, values }: Readonly<Props>) {
  const { t } = useTranslation();
  const { ctaLabelMax, ctaUrlMax } = APP_LIMITS;

  return (
    <WriteAndLook preview={<PopupPreview content={values} />}>
      <SectionCard title={t('marketing.campaigns.popup.content')}>
        <Stack spacing={2}>
          <PictureField control={control} name="image_url" folder="/app-popups" label={t('marketing.appPopups.popupImage')} hint={t('marketing.campaigns.popup.pictureHint')} />
          <RhfTextField
            control={control}
            name="cta_label"
            label={t('marketing.campaigns.popup.button')}
            hint={t('marketing.campaigns.popup.buttonHint', { vars: { max: ctaLabelMax } })}
            slotProps={{ htmlInput: { maxLength: ctaLabelMax } }}
          />
          <RhfTextField
            control={control}
            name="cta_url"
            label={t('marketing.campaigns.popup.buttonLink')}
            hint={t('marketing.campaigns.app.linkHint')}
            slotProps={{ htmlInput: { maxLength: ctaUrlMax } }}
          />
          <TrackingNote channel="POPUP" />
          <RhfSwitch control={control} name="close_button_enabled" label={t('marketing.campaigns.popup.close')} hint={t('marketing.campaigns.popup.closeHint')} />
        </Stack>
      </SectionCard>
    </WriteAndLook>
  );
}
