import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { WA_STAGE_OPTIONS } from '@duncit/utils';
import FieldGrid from '../fields/FieldGrid';
import { WaChipsField, WaComboField } from '../wa-lead-edit';
import { waBulkEditDefaults, waBulkEditSchema } from './wa-bulk-edit.schema';
import type { WaBulkEditFormProps, WaBulkEditValues } from './wa-bulk-edit.types';

/** What changes on every picked lead. A field left empty changes nothing. */
export default function WaBulkEditForm({ formId, lists, suggestions, busy, onSubmit }: Readonly<WaBulkEditFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => waBulkEditSchema(t), [t]);
  const { control, handleSubmit } = useForm<WaBulkEditValues>({ resolver: zodResolver(schema), defaultValues: waBulkEditDefaults });
  const campaign = useWatch({ control, name: 'campaign' });
  const noLists = lists.length === 0 ? t('crmWaLeads.lists.noManualLists') : undefined;

  return (
    <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate data-testid="wa-bulk-edit-form">
      <Stack spacing={1.5} sx={{ pt: 0.5 }}>
        <FieldGrid>
          <WaChipsField control={control} name="add_tags" disabled={busy} label={t('crmWaLeads.bulk.addTags')} suggestions={suggestions.tags} />
          <WaChipsField control={control} name="remove_tags" disabled={busy} label={t('crmWaLeads.bulk.removeTags')} suggestions={suggestions.tags} />
          <RhfSelect control={control} name="add_list_ids" size="small" multiple disabled={busy} options={lists} label={t('crmWaLeads.bulk.addLists')} hint={noLists} />
          <RhfSelect control={control} name="remove_list_ids" size="small" multiple disabled={busy} options={lists} label={t('crmWaLeads.bulk.removeLists')} />
          <RhfTextField control={control} name="stage" size="small" select disabled={busy} label={t('crmWa.field.stage')}>
            <MenuItem value="">{t('crmWaLeads.bulk.noChange')}</MenuItem>
            {WA_STAGE_OPTIONS.map((stage) => (
              <MenuItem key={stage.value} value={stage.value}>
                {t(stage.labelKey)}
              </MenuItem>
            ))}
          </RhfTextField>
          <WaComboField control={control} name="user_type" disabled={busy} label={t('crmWa.field.userType')} suggestions={suggestions.userTypes} />
          <WaComboField control={control} name="city" disabled={busy} label={t('crmWa.field.city')} suggestions={suggestions.cities} />
          <WaComboField control={control} name="area" disabled={busy} label={t('crmWa.field.area')} suggestions={suggestions.areas} />
          <WaComboField control={control} name="state" disabled={busy} label={t('crmWa.field.state')} suggestions={suggestions.states} />
          <RhfTextField control={control} name="campaign" size="small" select disabled={busy} label={t('crmWaLeads.bulk.campaign')}>
            <MenuItem value="">{t('crmWaLeads.bulk.noChange')}</MenuItem>
            <MenuItem value="EXCLUDE">{t('crmWaLeads.bulk.exclude')}</MenuItem>
            <MenuItem value="INCLUDE">{t('crmWaLeads.bulk.include')}</MenuItem>
          </RhfTextField>
        </FieldGrid>
        {campaign === 'EXCLUDE' && (
          <RhfTextField
            control={control}
            name="do_not_campaign_reason"
            size="small"
            disabled={busy}
            label={t('crmWaLeads.edit.reason')}
            hint={t('crmWaLeads.edit.reasonHint')}
          />
        )}
      </Stack>
    </form>
  );
}
