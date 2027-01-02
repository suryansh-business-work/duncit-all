import type { Translate } from '@/i18n/fallback';
import { useCallback, useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { ACCOUNT_DELETION_REVOKE_REASON, releaseSessionRevoked } from '@duncit/user-core';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  MobileAccountDeletionSettingsDocument,
  MobileCancelAccountDeletionRequestDocument,
  MobileMyAccountDeletionRequestDocument,
  MobileRequestAccountDeletionOtpDocument,
} from '@/graphql/account';
import { useCodeGoesToWhatsapp } from '@/hooks/useCodeGoesToWhatsapp';
import { useLogout } from '@/hooks/useLogout';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { DeletionPendingNotice } from './DeletionPendingNotice';
import { DeletionSubmittedDialog } from './DeletionSubmittedDialog';
import { IconDisc } from './IconDisc';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

interface Props {
  onDone: (message: string) => void;
}

export interface PendingRequest {
  request_id: string;
  requested_at: string;
  scheduled_delete_at: string;
}

const errMsg = (e: unknown, t: Translate) =>
  e instanceof Error ? e.message : t('mweb.account.somethingWentWrong');

/**
 * The deletion corner of Profile Settings — RN twin of mWeb's panel.
 *
 * Two states, never both: the member has an open request, or they can file
 * one. The banner replaces the row rather than sitting beside it, because a
 * "Request deletion" row under a "Deletion requested" notice reads as an
 * invitation to ask twice. The row is danger-coloured, never a filled button.
 */
export function DeletionRequestPanel({ onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const logout = useLogout();
  const byWhatsapp = useCodeGoesToWhatsapp();
  const [pending, setPending] = useState<PendingRequest | null>(null);
  const [submitted, setSubmitted] = useState<PendingRequest | null>(null);
  const [retentionDays, setRetentionDays] = useState<number | null>(null);
  const [step, setStep] = useState<'CONFIRM' | 'CODE' | null>(null);
  const timer = useOtpTimer();
  const [requesting, setRequesting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await graphqlRequest(MobileMyAccountDeletionRequestDocument, undefined, {
      auth: true,
    });
    setPending(data.myAccountDeletionRequest ?? null);
  }, []);

  useEffect(() => {
    let active = true;
    load().catch((e) => active && setError(errMsg(e, t)));
    return () => {
      active = false;
    };
  }, [load, t]);

  // The window, so the warning below quotes the number the server will actually
  // stamp the request with. A failure here leaves the generic wording rather
  // than a made-up figure.
  useEffect(() => {
    let active = true;
    graphqlRequest(MobileAccountDeletionSettingsDocument, undefined, { auth: true })
      .then((data) => {
        if (active) setRetentionDays(data.accountDeletionSettings.retention_days);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const startFlow = () => {
    setError(null);
    setRequesting(true);
    graphqlRequest(MobileRequestAccountDeletionOtpDocument, undefined, { auth: true })
      .then((res) => {
        timer.sent(res.requestAccountDeletionOtp);
        setStep('CODE');
      })
      .catch((e) => {
        // "Too soon" means a code is already out, so its box opens.
        if (timer.refused(e)) setStep('CODE');
        else setError(errMsg(e, t));
      })
      .finally(() => setRequesting(false));
  };

  const withdraw = () => {
    setCancelling(true);
    setError(null);
    graphqlRequest(MobileCancelAccountDeletionRequestDocument, undefined, { auth: true })
      .then(() => load())
      .then(() => onDone(t('mweb.account.deletion.withdrawn')))
      .catch((e) => setError(errMsg(e, t)))
      .finally(() => setCancelling(false));
  };

  const onSubmitted = (request: PendingRequest) => {
    setStep(null);
    setSubmitted(request);
  };

  const signOut = () => {
    setSubmitted(null);
    // The member has seen the date and the reference: end the hold the submit
    // took on the revoke frame, then sign out.
    releaseSessionRevoked(ACCOUNT_DELETION_REVOKE_REASON);
    logout().catch((e) => setError(errMsg(e, t)));
  };

  const channel = byWhatsapp ? 'Whatsapp' : '';
  const confirmMessage =
    retentionDays === null
      ? t(`mweb.account.deletion.confirmSealed${channel}`)
      : t(`mweb.account.deletion.confirmSealedDays${channel}`, { vars: { days: retentionDays } });

  const errorLine = error ? (
    <Text fontSize={13} color="$danger" testID="deletion-panel-error" role="alert">
      {error}
    </Text>
  ) : null;

  if (pending) {
    return (
      <DeletionPendingNotice
        pending={pending}
        cancelling={cancelling}
        onWithdraw={withdraw}
        errorLine={errorLine}
      />
    );
  }

  return (
    <YStack gap={10}>
      <XStack
        hitSlop={hitSlopFor(40)}
        testID="open-delete-account"
        role="button"
        aria-label={t('mweb.account.deletion.action')}
        tabIndex={0}
        onPress={() => setStep('CONFIRM')}
        alignItems="center"
        gap={16}
        pressStyle={PRESS_STYLE.row}
      >
        <IconDisc icon="delete-forever" tone="danger" />
        <Text flex={1} fontSize={15} fontWeight="500" color="$danger">
          {t('mweb.account.deletion.action')}
        </Text>
        <MaterialIcons name="chevron-right" size={22} color={muted} />
      </XStack>
      {errorLine}
      <ConfirmDialog
        open={step === 'CONFIRM'}
        title={t('mweb.account.deletion.confirmTitle')}
        message={confirmMessage}
        confirmLabel={
          requesting ? t('mweb.account.deletion.submitting') : t('mweb.account.deletion.confirmCta')
        }
        cancelLabel={t('mweb.common.cancel')}
        destructive
        onConfirm={startFlow}
        onCancel={() => setStep(null)}
      />
      <DeleteAccountDialog
        open={step === 'CODE'}
        onClose={() => setStep(null)}
        timer={timer}
        onSubmitted={onSubmitted}
      />
      <DeletionSubmittedDialog
        open={!!submitted}
        code={submitted?.request_id ?? ''}
        deletesOn={submitted?.scheduled_delete_at ?? ''}
        onSignOut={signOut}
      />
    </YStack>
  );
}
