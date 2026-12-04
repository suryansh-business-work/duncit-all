import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import {
  parseApiError,
  venueKitchenPath,
  venueKitchenRoleLabel,
  type VenueKitchenLogin,
} from '@duncit/utils';
import { REMOVE_VENUE_KITCHEN_LOGIN, VENUE_KITCHEN_LOGINS } from '../documents';
import KitchenLoginDialog from './KitchenLoginDialog';
import KitchenRoleRow from './KitchenRoleRow';

export interface VenueKitchenScreensProps {
  venueId: string;
  /**
   * The absolute address of a screen path (`/kitchen/<venue>/<role>`) on the
   * Partners console, where the screens live. The Partners console passes its
   * own origin, so a staging console hands out staging links.
   */
  screenUrl: (path: string) => string;
}

/**
 * Food Orders › Order screens: one link per role (Owner, Manager, Chef,
 * Kitchen), each opened with the e-mail and password set here. The owner copies
 * a link for each person; whoever signs in sees the live board their role
 * allows. Refunds never leave Venue Studio.
 */
export default function VenueKitchenScreens({ venueId, screenUrl }: Readonly<VenueKitchenScreensProps>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<VenueKitchenLogin | null>(null);
  const { data, loading, error, refetch } = useQuery(VENUE_KITCHEN_LOGINS, {
    variables: { venue_id: venueId },
    fetchPolicy: 'cache-and-network',
  });
  const [remove] = useMutation(REMOVE_VENUE_KITCHEN_LOGIN);
  const logins = data?.venueKitchenLogins ?? [];

  const reload = async () => {
    try {
      await refetch();
    } catch (failure) {
      notifyError(parseApiError(failure));
    }
  };

  const copy = async (login: VenueKitchenLogin, link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      notifySuccess(t('venueFoodOwner.kitchen.copied', { vars: { role: venueKitchenRoleLabel(t, login.role) } }));
    } catch {
      // No clipboard (an older browser, a page without permission): the link itself is the way out.
      notifyError(t('venueFoodOwner.kitchen.copyFailed', { vars: { link } }));
    }
  };

  const removeLogin = async (login: VenueKitchenLogin) => {
    const role = venueKitchenRoleLabel(t, login.role);
    const agreed = await confirm({
      title: t('venueFoodOwner.kitchen.removeTitle', { vars: { role } }),
      message: t('venueFoodOwner.kitchen.removeBody', { vars: { role } }),
      confirmLabel: t('venueFoodOwner.kitchen.removeConfirm'),
      cancelLabel: t('venueFoodOwner.common.cancel'),
      destructive: true,
    });
    if (!agreed) return;
    try {
      await remove({ variables: { venue_id: venueId, role: login.role } });
    } catch (failure) {
      notifyError(parseApiError(failure));
      return;
    }
    notifySuccess(t('venueFoodOwner.kitchen.removed', { vars: { role } }));
    await reload();
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }} data-testid="venue-kitchen-screens">
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="h6" component="h2">
            {t('venueFoodOwner.kitchen.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('venueFoodOwner.kitchen.intro')}
          </Typography>
          <Alert severity="info" variant="outlined">
            {t('venueFoodOwner.kitchen.refundNote')}
          </Alert>
        </Stack>
        {error && (
          <Alert severity="error" sx={{ mt: 2 }} data-testid="venue-kitchen-screens-error">
            {t('venueFoodOwner.kitchen.loadFailed')} {parseApiError(error)}
          </Alert>
        )}
        {loading && logins.length === 0 ? (
          <Stack spacing={1} sx={{ mt: 2 }} aria-busy="true" aria-label={t('venueFoodOwner.common.loading')}>
            <Skeleton variant="rounded" height={96} />
            <Skeleton variant="rounded" height={96} />
          </Stack>
        ) : (
          <div>
            {logins.map((login) => (
              <KitchenRoleRow
                key={login.role}
                login={login}
                link={screenUrl(venueKitchenPath(venueId, login.role))}
                onCopy={copy}
                onSetLogin={setEditing}
                onRemove={removeLogin}
              />
            ))}
          </div>
        )}
      </CardContent>
      <KitchenLoginDialog venueId={venueId} login={editing} onClose={() => setEditing(null)} onSaved={reload} />
    </Card>
  );
}
