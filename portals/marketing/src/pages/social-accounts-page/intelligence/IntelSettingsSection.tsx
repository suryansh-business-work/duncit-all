import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, LinearProgress } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { SocialIntelSettingsForm } from '../social-intel-settings-form';
import { SAVE_SOCIAL_INTEL_SETTINGS, SOCIAL_INTEL_SETTINGS, type SocialIntelSettings, type SocialIntelSettingsInput } from './intelligence.queries';

/** The Social Intelligence settings: read for every manager, saved only by one (the server checks). */
export default function IntelSettingsSection({ canEdit }: Readonly<{ canEdit: boolean }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ marketingSocialIntelSettings: SocialIntelSettings }>(SOCIAL_INTEL_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [saveMut] = useMutation<{ saveMarketingSocialIntelSettings: SocialIntelSettings }>(SAVE_SOCIAL_INTEL_SETTINGS);
  const settings = data?.marketingSocialIntelSettings;

  const save = async (input: SocialIntelSettingsInput) => {
    try {
      await saveMut({ variables: { input }, refetchQueries: ['MarketingSocialIntelSettings'], awaitRefetchQueries: true });
      notify(t('marketing.socialIntel.settingsSaved'), 'success');
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  if (loading && !settings) return <LinearProgress />;
  if (error && !settings) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (!settings) return null;
  // Saved values come back through the refetch; a fresh form starts clean from them.
  return <SocialIntelSettingsForm key={JSON.stringify(settings)} settings={settings} canEdit={canEdit} onSubmit={save} />;
}
