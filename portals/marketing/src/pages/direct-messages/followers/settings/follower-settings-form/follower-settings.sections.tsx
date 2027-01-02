import { useWatch } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import TimeOfDayField from '../../../../../forms/TimeOfDayField';
import { FOLLOWER_LIMITS, NUMBER_COPY, SWITCH_COPY, type FollowerNumber, type FollowerSwitch, type SectionProps } from './follower-settings.types';

const HALF = { xs: 12, md: 6 } as const;

function SwitchField({ control, disabled, name }: Readonly<SectionProps & { name: FollowerSwitch }>) {
  const { t } = useTranslation();
  return <RhfSwitch control={control} name={name} label={t(SWITCH_COPY[name].label)} hint={t(SWITCH_COPY[name].hint)} disabled={disabled} />;
}

function NumberField({ control, disabled, name }: Readonly<SectionProps & { name: FollowerNumber }>) {
  const { t } = useTranslation();
  const { min, max } = FOLLOWER_LIMITS[name];
  return (
    <Grid size={HALF}>
      <RhfTextField
        control={control}
        name={name}
        type="number"
        required
        disabled={disabled}
        label={t(NUMBER_COPY[name].label)}
        hint={t(NUMBER_COPY[name].hint)}
        slotProps={{ htmlInput: { min, max, step: 1 } }}
      />
    </Grid>
  );
}

/** How the lists are kept: how often, who is asked, and what X may cost. */
export function ReadingSection(props: Readonly<SectionProps>) {
  const { t } = useTranslation();
  const xOn = useWatch({ control: props.control, name: 'x_followers' });
  return (
    <SectionCard title={t('marketing.followers.settingsReading')} subtitle={t('marketing.followers.settingsReadingBody')}>
      <Stack spacing={2}>
        <SwitchField {...props} name="auto_read" />
        <SwitchField {...props} name="check_chats" />
        <SwitchField {...props} name="x_followers" />
        <Grid container spacing={2}>
          <NumberField {...props} name="read_every_hours" />
          {xOn && <NumberField {...props} name="x_read_limit" />}
        </Grid>
      </Stack>
    </SectionCard>
  );
}

/** One message to several: how many people, how far apart, at which hours, and how soon the same person again. */
export function BulkSection(props: Readonly<SectionProps>) {
  const { t } = useTranslation();
  const schedule = useWatch({ control: props.control, name: 'bulk_schedule' });
  const options = [
    { value: 'ALWAYS', label: t('marketing.followers.scheduleAlways') },
    { value: 'BETWEEN', label: t('marketing.followers.scheduleBetween') },
  ];
  return (
    <SectionCard title={t('marketing.followers.settingsBulk')} subtitle={t('marketing.followers.settingsBulkBody')}>
      <Stack spacing={2}>
        <SwitchField {...props} name="bulk_enabled" />
        <Grid container spacing={2}>
          <NumberField {...props} name="bulk_max" />
          <NumberField {...props} name="bulk_gap_seconds" />
          <NumberField {...props} name="bulk_person_gap_days" />
          <Grid size={HALF}>
            <RhfSelect control={props.control} name="bulk_schedule" label={t('marketing.followers.schedule')} hint={t('marketing.followers.scheduleHint')} options={options} disabled={props.disabled} />
          </Grid>
          {schedule === 'BETWEEN' && (
            <>
              <Grid size={HALF}>
                <TimeOfDayField {...props} name="bulk_from" label={t('marketing.followers.scheduleFrom')} />
              </Grid>
              <Grid size={HALF}>
                <TimeOfDayField {...props} name="bulk_to" label={t('marketing.followers.scheduleTo')} />
              </Grid>
            </>
          )}
        </Grid>
      </Stack>
    </SectionCard>
  );
}

/** What keeps an account from sending too much, one by one or to several. */
export function LimitsSection(props: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.followers.settingsLimits')} subtitle={t('marketing.followers.settingsLimitsBody')}>
      <Grid container spacing={2}>
        <NumberField {...props} name="account_daily_limit" />
      </Grid>
    </SectionCard>
  );
}
