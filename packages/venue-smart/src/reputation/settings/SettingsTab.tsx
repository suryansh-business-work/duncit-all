import { useMutation } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { useSmartAction } from '../../common/useSmartAction';
import { useReputationCopy } from '../copy';
import { ReputationSettingsForm, type ReputationSettingsValues } from '../forms/settings';
import Panel from '../Panel';
import { SAVE_REPUTATION_SETTINGS } from '../reputation.documents';
import type { SectionProps } from '../section.types';

/** The venue's Reviews & ratings settings; every section reads them again once they are saved. */
export default function SettingsTab({ venueId, settings }: Readonly<SectionProps>) {
  const { t } = useReputationCopy();
  const [save] = useMutation(SAVE_REPUTATION_SETTINGS, { refetchQueries: ['VenueReputationSettings', 'VenueReputationDashboard'], awaitRefetchQueries: true });
  const action = useSmartAction(t, 'venueReputation.common.failed', 'reputation.settings.save');
  const submit = async (input: ReputationSettingsValues) => {
    if (await action.run(() => save({ variables: { venue_id: venueId, input } }))) notifySuccess(t('venueReputation.common.saved'));
  };
  return (
    <Panel title={t('venueReputation.tabs.settings')} testId="reputation-settings-tab">
      <Stack spacing={1.5}>
        <ReputationSettingsForm settings={settings} onSubmit={submit} />
        {action.error ? (
          <Alert severity="error" role="alert" data-testid="reputation-settings-error">
            {action.error}
          </Alert>
        ) : null}
      </Stack>
    </Panel>
  );
}
