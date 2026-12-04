import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { makeOpenWaSettingsSchema, toOpenWaSettingsValues, type OpenWaSettingsValues } from '@duncit/forms/schemas';
import type { SettingsView } from '../queries';
import type { OpenWaSettingsInputValues } from './openwa-settings.types';
import { PaceSection, RolesSection, ScopeSection } from './SettingsSections';

interface Props {
  settings: SettingsView;
  canEditRoles: boolean;
  saving: boolean;
  onSubmit: (values: OpenWaSettingsValues) => void;
}

/** Who may use the gateway, what is out of reach, how fast it may write and how long it keeps things. */
export default function OpenWaSettingsForm({ settings, canEditRoles, saving, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeOpenWaSettingsSchema(t), [t]);
  const values = useMemo(() => toOpenWaSettingsValues(settings), [settings]);
  const {
    control,
    handleSubmit,
    reset,
    formState: { isDirty },
  } = useForm<OpenWaSettingsInputValues, unknown, OpenWaSettingsValues>({ resolver: zodResolver(schema), defaultValues: values, mode: 'onTouched' });
  useEffect(() => reset(values), [values, reset]);
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} aria-label={t('openwa.settings.title')}>
      <Stack spacing={2}>
        <RolesSection control={control} roles={settings.assignable_roles} editable={canEditRoles} />
        <ScopeSection control={control} />
        <PaceSection control={control} />
        <Stack direction="row" spacing={1}>
          <DuncitButton type="submit" loading={saving} disabled={!isDirty}>
            {t('openwa.settings.save')}
          </DuncitButton>
          <DuncitButton variant="text" disabled={!isDirty} onClick={() => reset(values)}>
            {t('openwa.settings.discard')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
