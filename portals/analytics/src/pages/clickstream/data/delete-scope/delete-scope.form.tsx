import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { CLICKSTREAM_PLATFORMS } from '../../common/labels';
import ConditionFields from './ConditionFields';
import { CONDITIONS, CONDITION_LABEL, MAX_IDS, MAX_OLDER_THAN_DAYS, deleteScopeSchema, type DeleteScopeValues } from './delete-scope.types';

interface Props {
  defaultValues: DeleteScopeValues;
  dataTypes: readonly string[];
  busy: boolean;
  onPreview: (values: DeleteScopeValues) => void;
}

/** What to delete: which data, which records (by date, age, id or person), narrowed by filters, read in one time zone. */
export default function DeleteScopeForm({ defaultValues, dataTypes, busy, onPreview }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit, setValue } = useForm<DeleteScopeValues>({
    defaultValues,
    resolver: zodResolver(
      deleteScopeSchema({
        typesRequired: t('analytics.clickstream.delete.typesRequired'),
        dateRequired: t('analytics.clickstream.delete.dateRequired'),
        rangeOrder: t('analytics.clickstream.delete.rangeOrder'),
        daysRange: t('analytics.clickstream.delete.daysRange', { vars: { max: MAX_OLDER_THAN_DAYS } }),
        idsRequired: t('analytics.clickstream.delete.idsRequired'),
        tooManyIds: t('analytics.clickstream.delete.tooManyIds', { vars: { max: MAX_IDS } }),
        userRequired: t('analytics.clickstream.delete.userRequired'),
        timezoneRequired: t('analytics.clickstream.delete.timezoneRequired'),
      })
    ),
    mode: 'onSubmit',
  });
  const [condition, userId] = useWatch({ control, name: ['condition', 'user_id'] });
  return (
    <form onSubmit={handleSubmit(onPreview)} noValidate data-testid="clickstream-delete-scope-form">
      <Stack spacing={2}>
        <RhfSelect<DeleteScopeValues>
          control={control}
          name="data_types"
          multiple
          required
          label={t('analytics.clickstream.delete.dataTypes')}
          options={dataTypes.map((key) => ({ value: key, label: key }))}
          slotProps={{ htmlInput: { 'data-testid': 'clickstream-delete-types' } }}
        />
        <RhfSelect<DeleteScopeValues>
          control={control}
          name="condition"
          required
          label={t('analytics.clickstream.delete.condition')}
          options={CONDITIONS.map((value) => ({ value, label: t(CONDITION_LABEL[value]) }))}
          slotProps={{ htmlInput: { 'data-testid': 'clickstream-delete-condition' } }}
        />
        <ConditionFields control={control} setValue={setValue} condition={condition} userId={userId} />
        <Typography variant="subtitle2">{t('analytics.clickstream.delete.filters')}</Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
          <RhfSelect<DeleteScopeValues>
            control={control}
            name="platform"
            label={t('analytics.clickstream.col.platform')}
            options={[{ value: '', label: t('analytics.product.filter.allPlatforms') }, ...CLICKSTREAM_PLATFORMS.map((one) => ({ value: one.value, label: t(one.label) }))]}
          />
          <RhfTextField<DeleteScopeValues> control={control} name="app_version" size="small" label={t('analytics.clickstream.col.appVersion')} />
          <RhfTextField<DeleteScopeValues> control={control} name="screen_name" size="small" label={t('analytics.clickstream.col.screen')} />
        </Stack>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
          <RhfTextField<DeleteScopeValues> control={control} name="component_id" size="small" label={t('analytics.clickstream.col.component')} />
          <RhfTextField<DeleteScopeValues> control={control} name="event_names" size="small" label={t('analytics.clickstream.delete.eventNames')} hint={t('analytics.clickstream.delete.idsHint')} />
          <RhfTextField<DeleteScopeValues>
            control={control}
            name="timezone"
            size="small"
            required
            label={t('analytics.clickstream.delete.timezone')}
            hint={t('analytics.clickstream.delete.timezoneHint')}
            slotProps={{ htmlInput: { 'data-testid': 'clickstream-delete-timezone' } }}
          />
        </Stack>
        <DuncitButton type="submit" variant="contained" loading={busy} sx={{ alignSelf: 'flex-start' }} data-testid="clickstream-delete-preview">
          {t('analytics.clickstream.delete.preview')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
