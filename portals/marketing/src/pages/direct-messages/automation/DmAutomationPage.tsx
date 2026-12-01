import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Stack } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { canManageChats } from '../roles';
import { DmAutomationForm } from './dm-automation-form';
import { SOCIAL_DM_AUTOMATION, UPDATE_SOCIAL_DM_AUTOMATION, type SocialDmAutomation } from './queries';

/** Marketing → Direct Messages → Automation. Everyone who works the DMs reads it; only a manager saves it, and the server refuses anyone else. */
export default function DmAutomationPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const { data, loading, error } = useQuery<{ socialDmAutomation: SocialDmAutomation }>(SOCIAL_DM_AUTOMATION, { fetchPolicy: 'cache-and-network' });
  const [saveMut] = useMutation<{ updateSocialDmAutomation: SocialDmAutomation }>(UPDATE_SOCIAL_DM_AUTOMATION);
  const settings = data?.socialDmAutomation;

  const save = async (input: SocialDmAutomation) => {
    try {
      await saveMut({ variables: { input }, refetchQueries: ['SocialDmAutomation'], awaitRefetchQueries: true });
      notify(t('marketing.dmAutomation.saved'), 'success');
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="dm-automation-page">
      <PageHeader title={t('marketing.dmAutomation.title')} subtitle={t('marketing.dmAutomation.subtitle')} />
      {loading && !settings && <LinearProgress aria-label={t('marketing.chats.loading')} />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {settings && (
        // Saved values come back through the refetch; a fresh form starts clean from them.
        <DmAutomationForm key={JSON.stringify(settings)} settings={settings} canEdit={canManageChats(user?.roles)} onSubmit={save} />
      )}
    </Stack>
  );
}
