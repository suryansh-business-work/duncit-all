import { Controller, useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import { useQuery } from '@apollo/client/react';
import { Alert, FormControl, FormControlLabel, Radio, RadioGroup, Stack } from '@mui/material';
import { RhfSwitch } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { CampaignChannel } from '../channels';
import { CAMPAIGN_SETTINGS, type CampaignSettings } from '../settings/queries';
import { nowLabel, whenTitle } from './launch-copy';
import MomentField from './MomentField';
import type { ScheduleValues, When } from './schema';

interface Props<V extends FieldValues, Out> {
  control: Control<V, unknown, Out>;
  /** Whose words it says it in; what is sent, when it does not say. */
  channel?: CampaignChannel;
  /** A message waits for quiet hours to end; a popup, a status or a post does not. */
  quiet?: boolean;
}

/** Now, at a time in the admin's zone, or not yet. */
export default function ScheduleFields<V extends FieldValues & ScheduleValues, Out>({ control, channel, quiet = true }: Readonly<Props<V, Out>>) {
  const { t } = useTranslation();
  const format = useDateFormat({ timeZoneAware: true });
  const when: When = useWatch({ control, name: 'when' as Path<V> });
  const { data } = useQuery<{ campaignSettings: CampaignSettings }>(CAMPAIGN_SETTINGS, { skip: !quiet });
  const settings = data?.campaignSettings;
  const title = whenTitle(t, channel);

  return (
    <SectionCard title={title}>
      <Stack spacing={2}>
        <Controller
          control={control}
          name={'when' as Path<V>}
          render={({ field }) => (
            <FormControl>
              <RadioGroup aria-label={title} value={field.value} onChange={field.onChange}>
                <FormControlLabel value="NOW" control={<Radio />} label={nowLabel(t, channel)} />
                <FormControlLabel value="LATER" control={<Radio />} label={t('marketing.campaigns.schedule.later')} />
                <FormControlLabel value="DRAFT" control={<Radio />} label={t('marketing.campaigns.schedule.draft')} />
              </RadioGroup>
            </FormControl>
          )}
        />
        {when === 'LATER' && <MomentField control={control} name={'at' as Path<V>} label={t('marketing.campaigns.schedule.at')} from={new Date()} />}
        {settings?.quiet_enabled && when !== 'DRAFT' && (
          <Stack spacing={1}>
            <Alert severity="info">
              {t('marketing.campaigns.schedule.quiet', { vars: { from: format.formatClock(settings.quiet_from), to: format.formatClock(settings.quiet_to) } })}
            </Alert>
            <RhfSwitch<V, Out> control={control} name={'ignore_quiet' as Path<V>} label={t('marketing.campaigns.schedule.ignoreQuiet')} />
          </Stack>
        )}
      </Stack>
    </SectionCard>
  );
}
