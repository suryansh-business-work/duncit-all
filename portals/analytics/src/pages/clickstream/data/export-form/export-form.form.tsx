import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { CATEGORIES, categoryLabel } from '../../common/labels';
import NumberField from '../../common/NumberField';
import { MAX_EXPORT_ROWS } from '../../common/useClickstreamExport';
import { EMPTY_EXPORT, exportSchema, type ExportValues } from './export-form.types';

/** Which events to export, in which format, and how many at most. */
export default function ExportForm({ onExport }: Readonly<{ onExport: (values: ExportValues) => void }>) {
  const { t } = useTranslation();
  const { control, handleSubmit } = useForm<ExportValues>({
    defaultValues: EMPTY_EXPORT,
    resolver: zodResolver(exportSchema({ limitRange: t('analytics.clickstream.export.limitRange', { vars: { max: MAX_EXPORT_ROWS } }) })),
    mode: 'onSubmit',
  });
  return (
    <form onSubmit={handleSubmit(onExport)} noValidate data-testid="clickstream-export-form">
      <Stack spacing={2}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
          <RhfSelect<ExportValues>
            control={control}
            name="format"
            label={t('analytics.clickstream.export.format')}
            options={[
              { value: 'CSV', label: t('analytics.clickstream.export.csv') },
              { value: 'JSON', label: t('analytics.clickstream.export.json') },
            ]}
          />
          <NumberField<ExportValues> control={control} name="limit" label={t('analytics.clickstream.export.limit')} min={1} max={MAX_EXPORT_ROWS} required testId="clickstream-export-limit" />
        </Stack>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
          <RhfSelect<ExportValues>
            control={control}
            name="category"
            label={t('analytics.clickstream.col.category')}
            options={[{ value: '', label: t('analytics.clickstream.filter.allCategories') }, ...CATEGORIES.map((key) => ({ value: key, label: categoryLabel(key, t) }))]}
          />
          <RhfTextField<ExportValues> control={control} name="screen_name" size="small" label={t('analytics.clickstream.col.screen')} />
          <RhfTextField<ExportValues> control={control} name="event_names" size="small" label={t('analytics.clickstream.delete.eventNames')} hint={t('analytics.clickstream.delete.idsHint')} />
        </Stack>
        <DuncitButton type="submit" variant="contained" startIcon={<DownloadIcon />} sx={{ alignSelf: 'flex-start' }} data-testid="clickstream-export-submit">
          {t('analytics.clickstream.export.download')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
