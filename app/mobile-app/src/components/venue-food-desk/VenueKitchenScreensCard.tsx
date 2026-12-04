import { useCallback, useState } from 'react';
import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Text, YStack } from 'tamagui';
import { partnerPortalUrl } from '@duncit/onboarding';
import { venueKitchenPath, venueKitchenRoleLabel, type VenueKitchenLogin } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { fetchKitchenLogins, removeKitchenLogin } from '@/services/venue-kitchen';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { KitchenLoginSheet } from './KitchenLoginSheet';
import { KitchenRoleCard } from './KitchenRoleCard';

/** The last answer the card got — what happened, or why it did not. */
type Notice = { tone: 'ok' | 'error'; text: string } | null;

/**
 * Food Orders › Order screens: one Partners console link per staff role
 * (Owner, Manager, Chef, Kitchen), each opened with the e-mail and password set
 * here. The Tamagui twin of @duncit/venue-food's VenueKitchenScreens, on the
 * same documents, labels and @duncit/forms rule.
 */
export function VenueKitchenScreensCard({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const [logins, setLogins] = useState<VenueKitchenLogin[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [editing, setEditing] = useState<VenueKitchenLogin | null>(null);
  const [removing, setRemoving] = useState<VenueKitchenLogin | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    setLogins(await fetchKitchenLogins(venueId));
  }, [venueId]);
  const query = useReloadableQuery(load, {
    onError: (error) =>
      setLoadError(`${t('venueFoodOwner.kitchen.loadFailed')} ${toErrorMessage(error)}`),
  });
  const reload = () => fireAndForget(query.refetch());

  const copy = async (login: VenueKitchenLogin, link: string) => {
    try {
      await Clipboard.setStringAsync(link);
      setNotice({
        tone: 'ok',
        text: t('venueFoodOwner.kitchen.copied', {
          vars: { role: venueKitchenRoleLabel(t, login.role) },
        }),
      });
    } catch {
      setNotice({
        tone: 'error',
        text: t('venueFoodOwner.kitchen.copyFailed', { vars: { link } }),
      });
    }
  };

  const open = (link: string) =>
    fireAndForget(
      Linking.openURL(link).catch((error: unknown) =>
        setNotice({ tone: 'error', text: toErrorMessage(error) }),
      ),
    );

  const confirmRemove = async () => {
    if (!removing) return;
    const role = venueKitchenRoleLabel(t, removing.role);
    setBusy(true);
    try {
      await removeKitchenLogin(venueId, removing.role);
      setNotice({ tone: 'ok', text: t('venueFoodOwner.kitchen.removed', { vars: { role } }) });
      reload();
    } catch (error) {
      setNotice({ tone: 'error', text: toErrorMessage(error) });
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  const removingRole = removing ? venueKitchenRoleLabel(t, removing.role) : '';

  return (
    <YStack gap={12} testID="venue-kitchen-screens">
      <SurfaceCard gap={6}>
        <Text fontSize={17} fontWeight="800" color="$color" role="heading">
          {t('venueFoodOwner.kitchen.title')}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('venueFoodOwner.kitchen.intro')}
        </Text>
        <Text fontSize={12.5} color="$warning">
          {t('venueFoodOwner.kitchen.refundNote')}
        </Text>
      </SurfaceCard>
      {notice ? (
        <Text
          role={notice.tone === 'ok' ? 'status' : 'alert'}
          testID="venue-kitchen-screens-notice"
          fontSize={13}
          color={notice.tone === 'ok' ? '$success' : '$danger'}
        >
          {notice.text}
        </Text>
      ) : null}
      {loadError ? (
        <Text role="alert" testID="venue-kitchen-screens-error" fontSize={13} color="$danger">
          {loadError}
        </Text>
      ) : null}
      {query.isLoading && logins.length === 0 ? (
        <Text testID="venue-kitchen-screens-loading" fontSize={13} color="$muted">
          {t('venueFoodOwner.common.loading')}
        </Text>
      ) : (
        logins.map((login) => (
          <KitchenRoleCard
            key={login.role}
            login={login}
            link={partnerPortalUrl(venueKitchenPath(venueId, login.role))}
            onCopy={(row, link) => fireAndForget(copy(row, link))}
            onOpen={open}
            onSetLogin={setEditing}
            onRemove={setRemoving}
          />
        ))
      )}
      <KitchenLoginSheet
        venueId={venueId}
        login={editing}
        onClose={() => setEditing(null)}
        onSaved={(_saved, message) => {
          setEditing(null);
          setNotice({ tone: 'ok', text: message });
          reload();
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        testID="kitchen-remove-confirm"
        title={t('venueFoodOwner.kitchen.removeTitle', { vars: { role: removingRole } })}
        message={t('venueFoodOwner.kitchen.removeBody', { vars: { role: removingRole } })}
        confirmLabel={t('venueFoodOwner.kitchen.removeConfirm')}
        cancelLabel={t('venueFoodOwner.common.cancel')}
        destructive
        busy={busy}
        onConfirm={() => fireAndForget(confirmRemove())}
        onCancel={() => setRemoving(null)}
      />
    </YStack>
  );
}
