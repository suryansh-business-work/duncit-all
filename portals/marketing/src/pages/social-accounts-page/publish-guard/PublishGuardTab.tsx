import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material';
import { notify, useConfirm } from '@duncit/dialogs';
import { PageIntro } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { PublishGuardForm, type PublishGuardFormValues } from '../publish-guard-form';
import { PublishGuardStopForm } from '../publish-guard-stop-form';
import { SAVE_SOCIAL_PUBLISH_GUARD, SET_SOCIAL_PUBLISHING_STOPPED, SOCIAL_PUBLISH_GUARD, type SocialPublishGuard } from './publishGuard.queries';

/** Changing the guard is a manager's — the same roles the server allows (social.publish.roles.ts PUBLISH_ROLES). */
const MANAGER_ROLES = new Set(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER']);

/**
 * Social Accounts › Guard: the limits every post keeps before it may be
 * scheduled or sent — from the composer, MCP, campaigns, Pod promotion or an
 * agent — and the emergency stop that keeps anything from going out.
 */
export default function PublishGuardTab() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { user } = useUserData();
  const canEdit = (user?.roles ?? []).some((role) => MANAGER_ROLES.has(role));
  const { data, loading, error } = useQuery<{ socialPublishGuard: SocialPublishGuard }>(SOCIAL_PUBLISH_GUARD);
  // The guard has no id to be found by in the cache: read it again after each change.
  const refetch = { refetchQueries: [{ query: SOCIAL_PUBLISH_GUARD }], awaitRefetchQueries: true };
  const [saveMut] = useMutation(SAVE_SOCIAL_PUBLISH_GUARD, refetch);
  const [stopMut] = useMutation(SET_SOCIAL_PUBLISHING_STOPPED, refetch);
  const guard = data?.socialPublishGuard;

  const run = async (work: () => Promise<unknown>, message: string) => {
    try {
      await work();
      notify(message, 'success');
    } catch (error_) {
      notify(parseApiError(error_), 'error');
    }
  };

  const save = (input: PublishGuardFormValues) => run(() => saveMut({ variables: { input } }), t('marketing.socialGuard.saved'));
  const setStopped = async (stopped: boolean, reason: string) => {
    const ok = await confirm({
      title: t(stopped ? 'marketing.socialGuard.stopTitle' : 'marketing.socialGuard.startTitle'),
      message: t(stopped ? 'marketing.socialGuard.stopBody' : 'marketing.socialGuard.startBody'),
      confirmLabel: t(stopped ? 'marketing.socialGuard.stop' : 'marketing.socialGuard.start'),
      destructive: stopped,
    });
    if (ok) await run(() => stopMut({ variables: { stopped, reason: reason || null } }), t(stopped ? 'marketing.socialGuard.stoppedDone' : 'marketing.socialGuard.startedDone'));
  };

  return (
    <Stack spacing={2} data-testid="publish-guard-tab">
      <PageIntro id="marketing.socialGuard" summary={t('marketing.socialGuard.intro')} dismissible />
      {loading && <LinearProgress />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {guard && (
        <>
          <Card variant="outlined">
            <CardContent>
              <Stack spacing={1.5}>
                <Typography variant="h6" component="h2">
                  {t('marketing.socialGuard.stopHeading')}
                </Typography>
                <PublishGuardStopForm key={String(guard.stopped)} guard={guard} canEdit={canEdit} onSubmit={setStopped} />
              </Stack>
            </CardContent>
          </Card>
          <Card variant="outlined">
            <CardContent>
              <Stack spacing={1.5}>
                <Typography variant="h6" component="h2">
                  {t('marketing.socialGuard.limitsHeading')}
                </Typography>
                <PublishGuardForm guard={guard} canEdit={canEdit} onSubmit={save} />
              </Stack>
            </CardContent>
          </Card>
        </>
      )}
    </Stack>
  );
}
