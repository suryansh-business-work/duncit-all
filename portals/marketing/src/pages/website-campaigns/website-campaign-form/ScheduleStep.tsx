import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import MomentInZone from '../../website-experience/component-form/MomentInZone';
import TimezoneField from '../../website-experience/editor/fields/TimezoneField';

/** When the campaign runs. Without a start it starts as it is published; without an end it runs until it is paused. */
export default function ScheduleStep() {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <TimezoneField />
      <MomentInZone name="starts_at" label={t('marketing.websiteExperience.startsAt')} hint={t('marketing.websiteCampaigns.form.startHint')} clearable />
      <MomentInZone name="ends_at" label={t('marketing.websiteExperience.endsAt')} hint={t('marketing.websiteCampaigns.form.endHint')} clearable />
    </Stack>
  );
}
