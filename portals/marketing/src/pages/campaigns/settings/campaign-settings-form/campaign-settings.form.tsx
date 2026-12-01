import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignSettings } from '../queries';
import { sectionLabel } from '../settings-copy';
import { campaignSettingsSchema, toSettingsInput, toSettingsValues, type CampaignSettingsValues, type SettingsSection } from './campaign-settings.types';
import { SECTION_INPUTS } from './fields';

interface Props {
  section: SettingsSection;
  settings: CampaignSettings;
  /** Everybody who runs campaigns may read how; a manager changes it. */
  readOnly: boolean;
  busy: boolean;
  errorMessage: string | null;
  onSubmit: (input: Partial<CampaignSettings>) => void;
}

/** One tab of the settings. It saves its own fields and leaves the others alone. */
export default function CampaignSettingsForm({ section, settings, readOnly, busy, errorMessage, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => zodResolver(campaignSettingsSchema(t)), [t]);
  const { control, handleSubmit, formState, reset } = useForm<CampaignSettingsValues>({ defaultValues: toSettingsValues(settings), resolver, mode: 'onChange' });
  // Read now: react-hook-form only follows a flag that was read while rendering.
  const { isDirty } = formState;
  const Inputs = SECTION_INPUTS[section];

  // What the server last answered is the baseline, not a pending edit.
  useEffect(() => reset(toSettingsValues(settings)), [reset, settings]);

  return (
    <form noValidate aria-label={sectionLabel(t, section)} onSubmit={handleSubmit((values) => onSubmit(toSettingsInput(values, section)))}>
      <Grid container spacing={2}>
        <Inputs control={control} disabled={readOnly || busy} />
        {!readOnly && <FormActionsRow busy={busy} disabled={!isDirty} errorMessage={errorMessage} submitLabel={t('marketing.campaigns.settings.save')} />}
      </Grid>
    </form>
  );
}
