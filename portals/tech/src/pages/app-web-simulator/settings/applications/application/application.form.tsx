import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { CATEGORY_KEY } from '../../../devices/labels';
import { ENVIRONMENT_KEY, optionsOf } from '../../../shared/labels';
import FormGrid, { Cell } from '../../forms/FormGrid';
import { resolverOf } from '../../forms/rules';
import { APPLICATION_KIND_KEY } from '../labels';
import SignInSection from './SignInSection';
import { applicationSchema, type ApplicationForm } from './application.types';
import { useApplicationMessages } from './useApplicationMessages';

interface Props {
  initial: ApplicationForm;
  busy: boolean;
  onSubmit: (values: ApplicationForm) => void;
  onCancel: () => void;
}

/** One application: where it is, how it is signed in to, and what a session in it may do. */
export default function ApplicationFormBody({ initial, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const messages = useApplicationMessages();
  const schema = useMemo(() => applicationSchema(messages), [messages]);
  const { control, handleSubmit } = useForm<ApplicationForm, unknown, ApplicationForm>({ resolver: resolverOf(schema), defaultValues: initial });
  const environment = useWatch({ control, name: 'environment' });

  return (
    <FormGrid onSubmit={handleSubmit(onSubmit)} submitLabel={t('shell.common.save')} busy={busy} onCancel={onCancel}>
      {environment === 'PRODUCTION' && (
        <Cell wide>
          <Alert severity="error">{t('simulatorAdmin.applications.productionNote')}</Alert>
        </Cell>
      )}
      <Cell>
        <RhfTextField control={control} name="name" label={t('shell.common.name')} hint={t('simulatorAdmin.applications.nameHint')} required />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="key" label={t('simulatorAdmin.common.key')} hint={t('simulatorAdmin.common.keyHint')} required />
      </Cell>
      <Cell>
        <RhfSelect control={control} name="kind" label={t('simulatorAdmin.applications.kindCol')} hint={t('simulatorAdmin.applications.kindHint')} options={optionsOf(APPLICATION_KIND_KEY, t)} />
      </Cell>
      <Cell>
        <RhfSelect control={control} name="environment" label={t('simulatorAdmin.common.environment')} hint={t('simulatorAdmin.applications.environmentHint')} options={optionsOf(ENVIRONMENT_KEY, t)} />
      </Cell>
      <Cell wide>
        <RhfTextField control={control} name="base_url" label={t('simulatorAdmin.applications.baseUrl')} hint={t('simulatorAdmin.applications.baseUrlHint')} required />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="navigation_hosts" label={t('simulatorAdmin.applications.navigationHosts')} hint={t('simulatorAdmin.applications.navigationHostsHint')} multiline minRows={3} required />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="resource_hosts" label={t('simulatorAdmin.applications.resourceHosts')} hint={t('simulatorAdmin.applications.resourceHostsHint')} multiline minRows={3} />
      </Cell>
      <SignInSection control={control} />
      <Cell>
        <RhfTextField control={control} name="privacy_selectors" label={t('simulatorAdmin.settings.privacySelectors')} hint={t('simulatorAdmin.settings.privacySelectorsHint')} multiline minRows={3} />
      </Cell>
      <Cell>
        <RhfSelect control={control} name="device_categories" label={t('simulatorAdmin.applications.deviceKinds')} hint={t('simulatorAdmin.applications.deviceKindsHint')} options={optionsOf(CATEGORY_KEY, t)} multiple />
      </Cell>
      <Cell>
        <RhfSwitch control={control} name="recording_allowed" label={t('simulatorAdmin.applications.recording')} hint={t('simulatorAdmin.applications.recordingHint')} />
      </Cell>
      <Cell>
        <RhfSwitch control={control} name="ai_allowed" label={t('simulatorAdmin.applications.ai')} hint={t('simulatorAdmin.applications.aiHint')} />
      </Cell>
      <Cell wide>
        <RhfSwitch control={control} name="enabled" label={t('simulatorAdmin.applications.enabled')} hint={t('simulatorAdmin.applications.enabledHint')} />
      </Cell>
      <Cell wide>
        <RhfTextField control={control} name="notes" label={t('simulatorAdmin.common.notes')} hint={t('simulatorAdmin.applications.notesHint')} multiline minRows={2} />
      </Cell>
    </FormGrid>
  );
}
