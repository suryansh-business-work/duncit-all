import { useEffect, useRef, useState } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import {
  CrmAppEnableTwoFactorDocument,
  CrmAppStartTwoFactorSetupDocument,
} from '@/graphql/profile';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';
import { RecoveryCodes } from './RecoveryCodes';
import { TwoFactorScanStep, type TwoFactorSetup } from './TwoFactorScanStep';

interface Props {
  onClose: () => void;
  /** Called once the app is on, so the tab reloads its facts. */
  onEnabled: () => void;
}

/**
 * Turn the authenticator app on: a fresh secret, added to the app, proved with
 * a code, then the recovery codes once. Nothing about signing in changes until
 * the code is right. While the codes show, only the button closes the sheet: a
 * stray press must not throw away the one copy of them.
 */
export function TwoFactorSetupSheet({ onClose, onEnabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [codes, setCodes] = useState<readonly string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);

  const begin = async () => {
    setError(null);
    try {
      const { startTwoFactorSetup } = await gqlRequest(CrmAppStartTwoFactorSetupDocument);
      setSetup(startTwoFactorSetup);
    } catch (err) {
      setError(errorMessage(err, t('shell.profile.genericError')));
    }
  };
  const start = () => fireAndForget(begin(), logs.crmApp, 'crm-app/TwoFactorSetupSheet', 'begin');

  // One secret per opening: a second one mid-scan would make the code being typed wrong.
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    start();
  });

  const dismiss = () => {
    if (!codes) onClose();
  };

  const enable = async (code: string) => {
    const { enableTwoFactor } = await gqlRequest(CrmAppEnableTwoFactorDocument, { code });
    haptics.success();
    setCodes(enableTwoFactor.recovery_codes);
    onEnabled();
  };

  return (
    <TabSheet
      open
      title={codes ? t('shell.twoFactor.recoveryTitle') : t('shell.twoFactor.setupTitle')}
      busy={codes !== null}
      onClose={dismiss}
      testID="two-factor-setup"
    >
      {setup || codes ? null : <StateView loading={!error} error={error} onRetry={start} inline />}
      {setup && !codes ? <TwoFactorScanStep setup={setup} onEnable={enable} /> : null}
      {codes ? (
        <>
          <RecoveryCodes codes={codes} />
          <DuncitButton
            label={t('shell.twoFactor.savedCodes')}
            onPress={onClose}
            fullWidth
            testID="two-factor-setup-done"
          />
        </>
      ) : null}
    </TabSheet>
  );
}
