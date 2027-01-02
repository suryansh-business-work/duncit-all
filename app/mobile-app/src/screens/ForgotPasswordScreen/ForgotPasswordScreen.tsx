import { useEffect, useRef, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { DIAL_CODE, EMAIL, PHONE_INTL } from '@duncit/regex';
import {
  buildPasswordRecoveryLabels,
  previousRecoveryStep,
  readRecoveryHandoff,
  recoveryDestination,
  recoveryHandoffSendable,
  recoveryHeading,
} from '@duncit/utils';
import { radii } from '@duncit/auth-tokens';

import { AuthScaffold } from '@/components/AuthScaffold';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RecoveryChannelStep } from '@/components/password-recovery/RecoveryChannelStep';
import { RecoveryCodeStep } from '@/components/password-recovery/RecoveryCodeStep';
import { RecoveryPasswordStep } from '@/components/password-recovery/RecoveryPasswordStep';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { usePasswordRecovery } from './usePasswordRecovery';
import { TEXT_TARGET } from '@/utils/hit-slop';

const SHAPES = { email: EMAIL, extension: DIAL_CODE, number: PHONE_INTL };

/**
 * Forgotten-password recovery: choose a channel, prove the code, set the
 * password. Tamagui twin of mWeb's ForgotPasswordPage (rule 27) — the step
 * machine and every label come from @duncit/utils (rule 40).
 *
 * Opened from "Forgot password?" beside the password box, it arrives holding
 * that step's tab and what was typed: an email gets its code by email, a number
 * by phone, sent at once. A blank or malformed box opens that tab prefilled.
 */
export function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const labels = buildPasswordRecoveryLabels(t);
  const { success } = useThemeColors();
  const route = useRoute<RouteProp<RootStackParamList, 'ForgotPassword'>>();
  // Read once; the param is cleared below so a remount cannot send again.
  const [handoff] = useState(() => readRecoveryHandoff(route.params?.recovery));
  const recovery = usePasswordRecovery(t('mweb.auth.somethingWentWrong'), handoff);
  const spent = useRef(false);
  useEffect(() => {
    if (!handoff || spent.current) return;
    spent.current = true;
    navigation.setParams({ recovery: undefined });
    if (recoveryHandoffSendable(handoff, SHAPES)) {
      recovery.sendCode(handoff.draft).catch(() => undefined);
    }
    // Once per arrival; the handoff is fixed for this mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { state, error, notFound, notSent, expiresInMinutes, testCode, timer, busy } = recovery;

  if (state.step === 'DONE') {
    return (
      <AuthScaffold
        testID="recovery-success"
        title={labels.doneTitle}
        accentWord={labels.doneTitleAccent}
        subtitle={labels.doneSubtitle}
      >
        <YStack alignItems="center" gap={24}>
          <MaterialIcons name="check-circle" size={64} color={success} />
          <PrimaryButton
            radius={radii.lg}
            testID="recovery-go-login"
            label={labels.continueToLogin}
            onPress={() => navigation.navigate('Login')}
          />
        </YStack>
      </AuthScaffold>
    );
  }

  // The step's own title only: the old "Step 1 of 3" caption and the channel
  // step's "choose where we should send…" line restated what the boxes say.
  const heading = recoveryHeading(state.step, labels);
  const canGoBack = previousRecoveryStep(state.step) !== null;

  return (
    <AuthScaffold testID="forgot-password-screen" title={heading.title} accentWord={heading.accent}>
      {state.step === 'CHANNEL' ? (
        <RecoveryChannelStep
          key={state.channel}
          channel={state.channel}
          labels={labels}
          defaultValues={state.draft}
          busy={busy.requesting}
          notFound={notFound}
          notSent={notSent}
          onChannel={recovery.setChannel}
          onSend={(draft) => {
            recovery.sendCode(draft).catch(() => undefined);
          }}
        />
      ) : null}

      {state.step === 'CODE' ? (
        <RecoveryCodeStep
          labels={labels}
          destination={recoveryDestination(state.channel, state.draft)}
          expiresInMinutes={expiresInMinutes}
          testCode={testCode}
          busy={busy.verifying}
          resending={busy.requesting}
          timer={timer}
          onVerify={(otp) => {
            recovery.submitCode(otp).catch(() => undefined);
          }}
          onResend={() => {
            recovery.sendCode(state.draft).catch(() => undefined);
          }}
        />
      ) : null}

      {state.step === 'PASSWORD' ? (
        <RecoveryPasswordStep
          labels={labels}
          busy={busy.saving}
          onSave={(password) => {
            recovery.submitPassword(password).catch(() => undefined);
          }}
        />
      ) : null}

      {error ? (
        <Text fontSize={14} color="$danger" testID="recovery-error" role="alert">
          {error}
        </Text>
      ) : null}

      {notFound && state.step === 'CHANNEL' ? (
        <YStack gap={8} alignItems="center">
          <Text fontSize={14} color="$muted">
            {labels.newToDuncit}
          </Text>
          <PrimaryButton
            radius={radii.lg}
            testID="recovery-create-account"
            label={labels.createAccount}
            onPress={() => navigation.navigate('Signup')}
          />
        </YStack>
      ) : null}

      <YStack gap={8} alignItems="center">
        {canGoBack ? (
          <Text
            testID="recovery-back"
            role="button"
            pressStyle={PRESS_STYLE.inline}
            fontSize={14}
            fontWeight="600"
            color="$accent"
            onPress={recovery.goBack}
            {...TEXT_TARGET}
          >
            {labels.back}
          </Text>
        ) : null}
        <XStack justifyContent="center" alignItems="center" gap={4}>
          <Text fontSize={14} color="$muted">
            {labels.rememberedIt}
          </Text>
          <Text
            testID="recovery-back-login"
            role="link"
            pressStyle={PRESS_STYLE.inline}
            fontSize={14}
            fontWeight="600"
            color="$accent"
            onPress={() => navigation.navigate('Login')}
            {...TEXT_TARGET}
          >
            {labels.backToLogin}
          </Text>
        </XStack>
      </YStack>
    </AuthScaffold>
  );
}
