import { useMemo } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, MenuItem, Stack } from '@mui/material';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import CheckIcon from '@mui/icons-material/Check';
import { DuncitButton } from '@duncit/buttons';
import { FormField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import DateField from '../fields/DateField';
import { EMPTY_FUNNEL_FILTERS, leadFunnelFiltersSchema, type LeadFunnelFilterValues } from './lead-funnel-filters.schema';
import type { LeadFunnelFiltersFormProps } from './lead-funnel-filters.types';

/** A select whose empty value is a real choice ("Any source", "Anyone"): shown as picked, label kept above it. */
const anyOption = (testId: string) => ({
  select: { displayEmpty: true },
  inputLabel: { shrink: true },
  htmlInput: { 'data-testid': testId },
});

/**
 * CRM › Leads › CRM Leads Funnel › Filters (React Hook Form + Zod). Nothing is
 * sent until Apply, so typing a city or picking dates does not reload the
 * funnel on every keystroke; Clear filters goes back to every lead at once.
 */
export default function LeadFunnelFiltersForm({ value, leadSources, assignees, priorities, onApply }: Readonly<LeadFunnelFiltersFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => leadFunnelFiltersSchema(t), [t]);
  const methods = useForm<LeadFunnelFilterValues>({ resolver: zodResolver(schema), mode: 'onChange', defaultValues: value });

  const apply = methods.handleSubmit((values) => onApply({ ...values, city: values.city.trim() }));
  const clear = () => {
    methods.reset(EMPTY_FUNNEL_FILTERS);
    onApply(EMPTY_FUNNEL_FILTERS);
  };

  return (
    <FormProvider {...methods}>
      <Box component="form" noValidate onSubmit={apply} aria-label={t('crmFunnel.funnel.filters.title')} data-testid="funnel-filters">
        <Box
          sx={{
            display: 'grid',
            gap: 1.5,
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: `repeat(${priorities ? 6 : 5}, minmax(0, 1fr))` },
          }}
        >
          <DateField name="from" label={t('crmFunnel.funnel.filters.from')} />
          <DateField name="to" label={t('crmFunnel.funnel.filters.to')} />
          <FormField name="lead_source" select size="small" label={t('crmFunnel.funnel.filters.source')} slotProps={anyOption('funnel-filter-source')}>
            <MenuItem value="">{t('crmFunnel.funnel.filters.anySource')}</MenuItem>
            {leadSources.map((source) => (
              <MenuItem key={source} value={source}>
                {source}
              </MenuItem>
            ))}
          </FormField>
          <FormField name="city" size="small" label={t('crmFunnel.funnel.filters.city')} slotProps={{ htmlInput: { 'data-testid': 'funnel-filter-city' } }} />
          <FormField
            name="assigned_user_id"
            select
            size="small"
            label={t('crmFunnel.funnel.filters.assignee')}
            slotProps={anyOption('funnel-filter-assignee')}
          >
            <MenuItem value="">{t('crmFunnel.funnel.filters.anyone')}</MenuItem>
            {assignees.map((person) => (
              <MenuItem key={person.id} value={person.id}>
                {person.label}
              </MenuItem>
            ))}
          </FormField>
          {priorities && (
            <FormField name="priority" select size="small" label={t('crmLeadsDash.filters.priority')} slotProps={anyOption('funnel-filter-priority')}>
              <MenuItem value="">{t('crmLeadsDash.filters.anyPriority')}</MenuItem>
              {priorities.map((priority) => (
                <MenuItem key={priority} value={priority}>
                  {priority}
                </MenuItem>
              ))}
            </FormField>
          )}
        </Box>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <DuncitButton variant="text" startIcon={<FilterAltOffIcon />} onClick={clear} data-testid="funnel-filters-clear">
            {t('crmFunnel.funnel.filters.clear')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" startIcon={<CheckIcon />} data-testid="funnel-filters-apply">
            {t('crmFunnel.funnel.filters.apply')}
          </DuncitButton>
        </Stack>
      </Box>
    </FormProvider>
  );
}
