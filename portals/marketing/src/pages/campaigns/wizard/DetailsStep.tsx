import type { Control, FieldValues, Path } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { DESCRIPTION_MAX, NAME_MAX, type DetailsValues } from './schema';

interface Props<V extends FieldValues, Out> {
  control: Control<V, unknown, Out>;
}

/** What a campaign is called and what it is for. Nobody it goes to reads either. */
export default function DetailsStep<V extends FieldValues & DetailsValues, Out>({ control }: Readonly<Props<V, Out>>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.campaigns.basics.title')} subtitle={t('marketing.campaigns.basics.subtitle')}>
      <Stack spacing={2}>
        <RhfTextField<V, Out>
          control={control}
          name={'name' as Path<V>}
          required
          label={t('marketing.common.campaignName')}
          hint={t('marketing.campaigns.basics.nameHint')}
          slotProps={{ htmlInput: { maxLength: NAME_MAX } }}
        />
        <RhfTextField<V, Out>
          control={control}
          name={'description' as Path<V>}
          multiline
          minRows={3}
          label={t('marketing.campaigns.basics.description')}
          hint={t('marketing.campaigns.basics.descriptionHint', { vars: { max: DESCRIPTION_MAX } })}
          slotProps={{ htmlInput: { maxLength: DESCRIPTION_MAX } }}
        />
      </Stack>
    </SectionCard>
  );
}
