import { useController, useWatch, type Control, type FieldValues, type Path } from 'react-hook-form';
import { useQuery } from '@apollo/client/react';
import { FormControlLabel, Radio, RadioGroup, Stack } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useCampaignNumbers } from '../../rates';
import { CAMPAIGN_SETTINGS, type CampaignSettings } from '../../settings/queries';
import MomentField from '../../wizard/MomentField';
import type { When } from '../../wizard/schema';
import type { End, ShownValues } from './app-schema';

interface Props<V extends FieldValues> {
  control: Control<V>;
}

/** The moment it stops, which is after it starts. */
function EndMoment<V extends FieldValues & ShownValues>({ control }: Readonly<Props<V>>) {
  const { t } = useTranslation();
  const when: When = useWatch({ control, name: 'when' as Path<V> });
  const at: string = useWatch({ control, name: 'at' as Path<V> });
  const starts = when === 'LATER' && at ? new Date(at) : new Date();
  return <MomentField control={control} name={'ends_at' as Path<V>} label={t('marketing.campaigns.app.endsAt')} from={starts} />;
}

/** When a popup or a status stops being shown: after the days Campaign Settings say, at a moment, or when somebody ends it. */
export default function EndCard<V extends FieldValues & ShownValues>({ control }: Readonly<Props<V>>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { field } = useController({ control, name: 'end' as Path<V> });
  const end: End = field.value;
  const days = useQuery<{ campaignSettings: CampaignSettings }>(CAMPAIGN_SETTINGS).data?.campaignSettings.popup_days;
  const after =
    days === undefined ? t('marketing.campaigns.app.endSettings') : t('marketing.campaigns.app.endDays', { count: days, vars: { n: numbers.count(days) } });

  return (
    <SectionCard title={t('marketing.campaigns.app.endTitle')} subtitle={t('marketing.campaigns.app.endText')}>
      <Stack spacing={2}>
        <RadioGroup aria-label={t('marketing.campaigns.app.endTitle')} value={end} onChange={field.onChange}>
          <FormControlLabel value="DAYS" control={<Radio />} label={after} />
          <FormControlLabel value="AT" control={<Radio />} label={t('marketing.campaigns.app.endAt')} />
          <FormControlLabel value="OPEN" control={<Radio />} label={t('marketing.campaigns.app.endOpen')} />
        </RadioGroup>
        {end === 'AT' && <EndMoment control={control} />}
      </Stack>
    </SectionCard>
  );
}
