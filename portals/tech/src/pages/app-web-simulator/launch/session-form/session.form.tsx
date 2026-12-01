import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Grid } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAccess } from '../../shared/access';
import type { LaunchApplication, LaunchDevice } from '../queries';
import AccountField from './AccountField';
import ProductionFields from './ProductionFields';
import { applicationOptions, browserOptions, deviceOptions, devicesFor, environmentOptions, modeOptions, networkOptions, orientationOptions } from './options';
import { BLANK_SESSION, sessionSchema, type SessionValues } from './session.types';

const HALF = { xs: 12, sm: 6 } as const;

interface Props {
  applications: readonly LaunchApplication[];
  devices: readonly LaunchDevice[];
  busy: boolean;
  /** The simulator is stopped for everyone. */
  stopped: boolean;
  onSubmit: (values: SessionValues) => Promise<void>;
}

/** What to open, on which device, as whom. */
export default function SessionFormBody({ applications, devices, busy, stopped, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { can } = useSimulatorAccess();
  const schema = useMemo(
    () =>
      sessionSchema({
        applicationRequired: t('simulator.launch.error.application'),
        deviceRequired: t('simulator.launch.error.device'),
        accountRequired: t('simulator.launch.error.account'),
        startPath: t('simulator.launch.error.startPath'),
        startPathLong: t('simulator.launch.error.startPathLong'),
        confirmProduction: t('simulator.launch.error.confirmProduction'),
      }),
    [t],
  );
  const { control, handleSubmit, setValue, getValues } = useForm<SessionValues>({ resolver: zodResolver(schema), defaultValues: BLANK_SESSION });
  const environment = useWatch({ control, name: 'environment' });
  const applicationId = useWatch({ control, name: 'application_id' });
  const mode = useWatch({ control, name: 'mode' });

  const application = applications.find(({ id }) => id === applicationId);
  const supported = useMemo(() => devicesFor(devices, application), [devices, application]);
  const aiAllowed = can('simulator.automation.execute') && application?.ai_allowed !== false;

  // Another environment is another list of applications, and a new answer to "is this really production".
  useEffect(() => {
    setValue('application_id', '');
    setValue('confirm_production', false);
    setValue('allow_changes', false);
  }, [environment, setValue]);

  // An account belongs to one application and to one kind of session.
  useEffect(() => {
    setValue('account_id', '');
  }, [applicationId, mode, setValue]);

  useEffect(() => {
    if (!supported.some(({ id }) => id === getValues('device_id'))) setValue('device_id', '');
  }, [supported, getValues, setValue]);

  useEffect(() => {
    if (!aiAllowed) setValue('mode', 'MANUAL');
  }, [aiAllowed, setValue]);

  return (
    <Grid container component="form" noValidate spacing={1.5} onSubmit={handleSubmit(onSubmit)} aria-label={t('simulator.launch.formLabel')}>
      <Grid size={12}>
        <Alert severity="info">{t('simulator.launch.emulation')}</Alert>
      </Grid>
      <Grid size={HALF}>
        <RhfSelect control={control} name="environment" label={t('simulator.session.environment')} options={environmentOptions(applications, t)} hint={t('simulator.launch.environmentHint')} />
      </Grid>
      <Grid size={HALF}>
        <RhfSelect
          control={control}
          name="application_id"
          label={t('simulator.session.application')}
          options={applicationOptions(applications, environment)}
          hint={t('simulator.launch.applicationHint')}
          required
        />
      </Grid>
      <Grid size={HALF}>
        <RhfSelect control={control} name="device_id" label={t('simulator.session.device')} options={deviceOptions(supported)} hint={t('simulator.launch.deviceHint')} required />
      </Grid>
      <Grid size={HALF}>
        <RhfSelect control={control} name="browser" label={t('simulator.session.browser')} options={browserOptions(t)} hint={t('simulator.launch.browserHint')} />
      </Grid>
      <Grid size={HALF}>
        <AccountField control={control} application={application} environment={environment} mode={mode} />
      </Grid>
      <Grid size={HALF}>
        <RhfSelect control={control} name="mode" label={t('simulator.session.colMode')} options={modeOptions(aiAllowed, t)} hint={t('simulator.launch.modeHint')} />
      </Grid>
      <Grid size={HALF}>
        <RhfSelect control={control} name="orientation" label={t('simulator.launch.orientation')} options={orientationOptions(t)} />
      </Grid>
      <Grid size={HALF}>
        <RhfSelect control={control} name="network_profile" label={t('simulator.session.network')} options={networkOptions(t)} />
      </Grid>
      <Grid size={12}>
        <RhfTextField control={control} name="start_path" label={t('simulator.launch.startPath')} hint={t('simulator.launch.startPathHint')} />
      </Grid>
      {environment === 'PRODUCTION' && (
        <Grid size={12}>
          <ProductionFields control={control} />
        </Grid>
      )}
      <FormActionsRow submitLabel={t('simulator.launch.submit')} startIcon={<PlayArrowIcon />} busy={busy} disabled={stopped} />
    </Grid>
  );
}
