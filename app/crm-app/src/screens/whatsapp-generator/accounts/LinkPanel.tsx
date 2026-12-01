import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { waAccountLabel, waConnectionStatusView } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import type { WaAccount } from '@/features/wa/types';
import { useLinkQr } from '@/features/whatsapp-generator/useLinkQr';
import type { WaAccountsState } from '@/features/whatsapp-generator/useWaAccounts';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { LinkSteps } from './LinkSteps';
import { PairingCode } from './PairingCode';
import { QrCode } from './QrCode';

const SCOPE = 'crm-app/WhatsAppLink';

interface WaysProps {
  account: WaAccount;
  label: string;
  qr: string | undefined;
}

/** The QR with the steps to scan it, or a code to type for a phone that cannot scan. */
function LinkWays({ account, label, qr }: Readonly<WaysProps>) {
  const { t } = useTranslation();
  const [withNumber, setWithNumber] = useState(false);
  const waiting = account.is_linked
    ? t('crmWaGen.accounts.resuming', { vars: { account: label } })
    : t('crmWaGen.accounts.preparing');
  return (
    <YStack gap="$3">
      <YStack alignItems="center">
        <QrCode qr={qr} waitingText={waiting} />
      </YStack>
      <LinkSteps />
      {withNumber ? <PairingCode accountId={account.id} /> : null}
      <DuncitButton
        label={withNumber ? t('crmWaGen.accounts.withQr') : t('crmWaGen.accounts.withNumber')}
        onPress={() => setWithNumber((on) => !on)}
        variant="ghost"
        size="sm"
        disabled={!qr && !withNumber}
        testID="wa-link-with-number"
      />
      <Text color="$muted" fontSize="$2" textAlign="center">
        {t('crm.tools.helpStepStuck')}
      </Text>
    </YStack>
  );
}

interface Props {
  account: WaAccount;
  wa: WaAccountsState;
  /** Something else is connected, so linking this one can be given up. */
  canCancel: boolean;
  onLogout: (account: WaAccount) => void;
}

/**
 * Linking one account: its QR is on screen as soon as the gateway has one. A session that stalls
 * offers Restart — the portal's LinkPanel.
 */
export function LinkPanel({ account, wa, canCancel, onLogout }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const run = (restart: boolean) =>
    fireAndForget(wa.start(account.id, restart), logs.crmApp, SCOPE, 'start');
  const qr = useLinkQr(account, () => run(true));
  const view = waConnectionStatusView(account.status);
  const connecting = account.status === 'CONNECTING';
  const failed = account.status === 'ERROR';
  const stalled = connecting || failed;
  const busy = wa.busy !== null;
  // The gateway holds a failure's reason in memory only, so after it restarts a failed session has none.
  const failedNoReason = failed ? t('crm.tools.sessionFailedNoReason') : null;
  const error = wa.actionError || account.last_error || failedNoReason;
  const label = waAccountLabel(account, t('crmWaGen.accounts.unnamed'));

  return (
    <YStack gap="$3" testID="wa-link-panel">
      <XStack alignItems="center" gap="$2" flexWrap="wrap">
        <Text fontWeight="700" role="heading">
          {t('crmWaGen.accounts.linkTitle')}
        </Text>
        <ToneChip label={t(view.labelKey)} tone={view.tone} testID="wa-status" />
      </XStack>
      {error ? <AuthAlert message={error} testID="wa-link-error" /> : null}
      {connecting || busy ? (
        <LinkWays account={account} label={label} qr={qr} />
      ) : (
        <Text color="$muted">{t('crmWaGen.accounts.stopped')}</Text>
      )}
      <DuncitButton
        label={stalled ? t('crm.tools.restartConnection') : t('crmWaGen.accounts.start')}
        icon={
          <MaterialIcons
            name={stalled ? 'restart-alt' : 'qr-code-2'}
            size={MOBILE.iconSm}
            color={stalled ? theme.accentText?.val : theme.onPrimary?.val}
          />
        }
        onPress={() => run(stalled)}
        variant={stalled ? 'outline' : 'solid'}
        loading={busy}
        fullWidth
        testID="wa-connect"
      />
      {canCancel ? (
        <DuncitButton
          label={t('crmWaGen.accounts.cancelLinking')}
          onPress={() =>
            fireAndForget(wa.cancelLinking(account.id), logs.crmApp, SCOPE, 'cancelLinking')
          }
          variant="ghost"
          disabled={busy}
          fullWidth
          testID="wa-cancel-linking"
        />
      ) : null}
      {account.is_linked ? (
        <DuncitButton
          label={t('crmWaGen.accounts.logoutOf', { vars: { account: label } })}
          onPress={() => onLogout(account)}
          variant="ghost"
          tone="danger"
          disabled={busy}
          fullWidth
          testID="wa-link-logout"
        />
      ) : null}
    </YStack>
  );
}
