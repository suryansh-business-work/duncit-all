import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, MenuItem, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { WA_STAGE_OPTIONS } from '@duncit/utils';
import FieldGrid from '../fields/FieldGrid';
import WaChipsField from './WaChipsField';
import WaComboField from './WaComboField';
import { waLeadEditSchema } from './wa-lead-edit.schema';
import type { WaLeadEditFormProps, WaLeadEditValues } from './wa-lead-edit.types';

/** Everything a person may change on one lead: who and where they are, tags, lists, stage, notes and campaigns. */
export default function WaLeadEditForm({ defaultValues, lists, suggestions, saving, error, onSubmit }: Readonly<WaLeadEditFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => waLeadEditSchema(t), [t]);
  const { control, handleSubmit } = useForm<WaLeadEditValues>({ resolver: zodResolver(schema), defaultValues });
  const excluded = useWatch({ control, name: 'do_not_campaign' });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="wa-lead-edit-form">
      <Stack spacing={2}>
        {error && <Alert severity="error">{error}</Alert>}
        <FieldGrid>
          <RhfTextField control={control} name="name" size="small" disabled={saving} label={t('crmWa.field.name')} />
          <RhfTextField control={control} name="stage" size="small" select disabled={saving} label={t('crmWa.field.stage')}>
            {WA_STAGE_OPTIONS.map((stage) => (
              <MenuItem key={stage.value} value={stage.value}>
                {t(stage.labelKey)}
              </MenuItem>
            ))}
          </RhfTextField>
          <WaComboField control={control} name="city" disabled={saving} label={t('crmWa.field.city')} suggestions={suggestions.cities} />
          <WaComboField control={control} name="area" disabled={saving} label={t('crmWa.field.area')} suggestions={suggestions.areas} />
          <WaComboField control={control} name="state" disabled={saving} label={t('crmWa.field.state')} suggestions={suggestions.states} />
          <WaComboField control={control} name="user_type" disabled={saving} label={t('crmWa.field.userType')} suggestions={suggestions.userTypes} />
          <WaComboField control={control} name="language" disabled={saving} label={t('crmWa.field.language')} suggestions={suggestions.languages} />
          <RhfSelect
            control={control}
            name="list_ids"
            size="small"
            multiple
            disabled={saving}
            options={lists}
            label={t('crmWaLeads.lists.manualLists')}
            hint={lists.length === 0 ? t('crmWaLeads.lists.noManualLists') : undefined}
          />
        </FieldGrid>
        <WaChipsField
          control={control}
          name="tags"
          disabled={saving}
          label={t('crmWa.field.tags')}
          hint={t('crmWaLeads.edit.tagsHint')}
          suggestions={suggestions.tags}
        />
        <RhfTextField control={control} name="notes" size="small" multiline minRows={3} disabled={saving} label={t('crmWa.field.notes')} />
        <RhfSwitch
          control={control}
          name="do_not_campaign"
          disabled={saving}
          label={t('crmWa.field.doNotCampaign')}
          hint={t('crmWaLeads.edit.doNotCampaignHint')}
        />
        {excluded && (
          <RhfTextField
            control={control}
            name="do_not_campaign_reason"
            size="small"
            disabled={saving}
            label={t('crmWaLeads.edit.reason')}
            hint={t('crmWaLeads.edit.reasonHint')}
          />
        )}
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" loading={saving}>
            {t('shell.common.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
