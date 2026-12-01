import { useFormContext } from 'react-hook-form';
import { Stack } from '@mui/material';
import type { WebsiteOccasionType } from '@duncit/gql-types';
import { RhfSelect } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { NameFields, SitesAndPriority } from '../../website-experience/editor/steps/SharedBasics';
import type { SiteDef } from '../../website-experience/types';
import type { OccasionFormValues } from './website-occasion.types';

interface Props {
  types: readonly WebsiteOccasionType[];
  sites: readonly SiteDef[];
}

/** What the occasion is and where it shows. */
export default function BasicsStep({ types, sites }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<OccasionFormValues>();
  return (
    <Stack spacing={2}>
      <NameFields />
      <RhfSelect
        control={control}
        name="occasion_type"
        required
        label={t('marketing.websiteOccasions.form.type')}
        hint={t('marketing.websiteOccasions.form.typeHint')}
        options={types.map(({ key, name, movable }) => ({ value: key, label: movable ? t('marketing.websiteOccasions.form.movableType', { vars: { name } }) : name }))}
      />
      <SitesAndPriority sites={sites} />
    </Stack>
  );
}
