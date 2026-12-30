import { Controller, type Control } from 'react-hook-form';
import { Grid } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import TimeOfDayField from '../../../../forms/TimeOfDayField';
import DevicesField from '../../wizard/audience/DevicesField';
import { numberCopy } from '../settings-copy';
import { LIMITS, type CampaignSettingsValues, type NumberSetting, type SettingsSection } from './campaign-settings.types';

interface FieldsProps {
  control: Control<CampaignSettingsValues>;
  disabled: boolean;
}

const HALF = { xs: 12, md: 6 } as const;

function NumberField({ control, disabled, name }: Readonly<FieldsProps & { name: NumberSetting }>) {
  const { t } = useTranslation();
  const [min, max] = LIMITS[name];
  const { label, hint } = numberCopy(t, name);
  return (
    <Grid size={HALF}>
      <RhfTextField control={control} name={name} type="number" required disabled={disabled} label={label} hint={hint} slotProps={{ htmlInput: { min, max, step: 1 } }} />
    </Grid>
  );
}

function TimeField(props: Readonly<FieldsProps & { name: 'quiet_from' | 'quiet_to'; label: string }>) {
  return (
    <Grid size={HALF}>
      <TimeOfDayField {...props} />
    </Grid>
  );
}

function GeneralFields(props: Readonly<FieldsProps>) {
  const { t } = useTranslation();
  const { control, disabled } = props;
  return (
    <>
      <Grid size={12}>
        <RhfSwitch control={control} name="quiet_enabled" disabled={disabled} label={t('marketing.campaigns.settings.quiet')} hint={t('marketing.campaigns.settings.quietHint')} />
      </Grid>
      <TimeField {...props} name="quiet_from" label={t('marketing.campaigns.settings.quietFrom')} />
      <TimeField {...props} name="quiet_to" label={t('marketing.campaigns.settings.quietTo')} />
      <NumberField {...props} name="attribution_days" />
      <Grid size={12}>
        <RhfSwitch control={control} name="utm_enabled" disabled={disabled} label={t('marketing.campaigns.settings.utm')} hint={t('marketing.campaigns.settings.utmHint')} />
      </Grid>
      <Grid size={12}>
        <RhfSwitch control={control} name="require_consent" disabled={disabled} label={t('marketing.campaigns.settings.requireConsent')} hint={t('marketing.campaigns.settings.requireConsentHint')} />
      </Grid>
    </>
  );
}

function EmailFields(props: Readonly<FieldsProps>) {
  const { t } = useTranslation();
  const { control, disabled } = props;
  return (
    <>
      <NumberField {...props} name="email_per_minute" />
      <Grid size={HALF}>
        <RhfTextField control={control} name="email_reply_to" type="email" disabled={disabled} label={t('marketing.campaigns.email.replyTo')} hint={t('marketing.campaigns.settings.replyToHint')} />
      </Grid>
      <NumberField {...props} name="email_cap_count" />
      <NumberField {...props} name="email_cap_days" />
      <Grid size={12}>
        <RhfTextField control={control} name="email_test_to" multiline minRows={3} disabled={disabled} label={t('marketing.campaigns.settings.testTo')} hint={t('marketing.campaigns.settings.testToHint')} />
      </Grid>
    </>
  );
}

function WhatsappFields(props: Readonly<FieldsProps>) {
  const { t } = useTranslation();
  const { control, disabled } = props;
  return (
    <>
      <NumberField {...props} name="whatsapp_per_minute" />
      <NumberField {...props} name="whatsapp_low_wallet" />
      <Grid size={12}>
        <RhfSwitch control={control} name="whatsapp_block_low_wallet" disabled={disabled} label={t('marketing.campaigns.settings.blockLowWallet')} hint={t('marketing.campaigns.settings.blockLowWalletHint')} />
      </Grid>
    </>
  );
}

function AppFields(props: Readonly<FieldsProps>) {
  const { control, disabled } = props;
  return (
    <>
      <NumberField {...props} name="app_per_minute" />
      <NumberField {...props} name="popup_days" />
      <Grid size={12}>
        <Controller
          control={control}
          name="app_devices"
          render={({ field, fieldState }) => (
            <DevicesField value={field.value} error={fieldState.error?.message} disabled={disabled} onChange={field.onChange} />
          )}
        />
      </Grid>
    </>
  );
}

function SocialFields(props: Readonly<FieldsProps>) {
  return (
    <>
      <NumberField {...props} name="social_sync_hours" />
      <NumberField {...props} name="social_insight_days" />
    </>
  );
}

/** The fields of each tab. */
export const SECTION_INPUTS: Readonly<Record<SettingsSection, typeof GeneralFields>> = {
  general: GeneralFields,
  email: EmailFields,
  whatsapp: WhatsappFields,
  app: AppFields,
  social: SocialFields,
};
