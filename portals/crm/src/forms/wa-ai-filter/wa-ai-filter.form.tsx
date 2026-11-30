import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { waAiFilterSchema } from './wa-ai-filter.schema';
import type { WaAiFilterFormProps, WaAiFilterValues } from './wa-ai-filter.types';

/** One sentence about who to find; AI answers with the rules. */
export default function WaAiFilterForm({ busy, onSubmit }: Readonly<WaAiFilterFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => waAiFilterSchema(t), [t]);
  const { control, handleSubmit } = useForm<WaAiFilterValues>({ resolver: zodResolver(schema), defaultValues: { prompt: '' } });
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="wa-ai-filter-form">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'flex-start' } }}>
        <RhfTextField
          control={control}
          name="prompt"
          size="small"
          disabled={busy}
          label={t('crmWaLeads.filter.askLabel')}
          placeholder={t('crmWaLeads.filter.askPlaceholder')}
          hint={t('crmWaLeads.filter.askHint')}
        />
        <DuncitButton type="submit" variant="outlined" startIcon={<AutoAwesomeIcon />} loading={busy} sx={{ flexShrink: 0 }}>
          {t('crmWaLeads.filter.ask')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
