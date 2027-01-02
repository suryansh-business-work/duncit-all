import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import { addVenueCameraDefaults, makeAddVenueCameraSchema } from '@duncit/forms/schemas';
import { anyVenueCameraOn } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { StepProgressBar } from '@/components/StepProgressBar';
import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { ActionError } from '../devices/LoadStates';
import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { DetailsStep, KindStep, PurposeStep } from './AddCameraSteps';
import { kindOptions, purposeOptions, type AddCameraValues } from './cameraCopy';
import { CAMERA_SIGN_IN_DEFAULTS, cameraSignInSchema } from './cameraSignIn.types';
import { ChannelResults } from './ChannelResults';
import { PairCameraStep } from './PairCameraStep';
import { useAddCameras } from './useAddCameras';

const STEPS = ['kind', 'purpose', 'details'] as const;

/**
 * The three steps of adding a camera. Another phone needs no form: its last
 * step is one QR to scan (PairCameraStep). Every other kind is one form whose
 * save opens the new camera. Several recorder channels end on how each went.
 */
function AddCameraFlow({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [step, setStep] = useState(1);
  /** The owner would rather pick a phone that joined earlier than show a QR. */
  const [byHand, setByHand] = useState(false);
  const cameras = useAddCameras(venueId);
  const schema = useMemo(
    () => makeAddVenueCameraSchema<VenueCameraKind, VenueCameraPurpose>(t).and(cameraSignInSchema),
    [t],
  );
  const { control, handleSubmit, setValue } = useForm<AddCameraValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      ...addVenueCameraDefaults<VenueCameraKind, VenueCameraPurpose>(),
      ...CAMERA_SIGN_IN_DEFAULTS,
    },
  });
  const [kind, purpose] = useWatch({ control, name: ['kind', 'purpose'] });
  const pairing =
    step === STEPS.length && kind === VenueCameraKind.Phone && !byHand ? purpose : null;
  /** This phone has its own one tap under the choice, so there is no step to go on to. */
  const thisPhone = kind === 'THIS_PHONE';
  const ready = step === 1 ? kind !== null : purpose !== null;
  /** A pairing QR and This phone carry their own way on, so neither has a Next. */
  const next = !pairing && !thisPhone;

  const open = (id: string) => navigation.replace('VenueSmartCamera', { id });
  const save = handleSubmit(async (values) => {
    const id = await cameras.add(values);
    if (id) open(id);
  });

  if (cameras.results) {
    return (
      <ChannelResults
        results={cameras.results}
        busy={cameras.busy}
        error={cameras.error}
        onRetry={() => void save()}
        onDone={() => navigation.goBack()}
      />
    );
  }
  return (
    <YStack gap={16}>
      <StepProgressBar
        steps={STEPS}
        current={step}
        label={t('venueSmartCameras.cameras.add.stepOf', { vars: { step, total: STEPS.length } })}
      />
      <Text testID="venue-smart-camera-step" fontSize={13} color="$muted">
        {t('venueSmartCameras.cameras.add.stepOf', { vars: { step, total: STEPS.length } })}
      </Text>
      {step === 1 ? (
        <KindStep
          options={kindOptions(t, isOn)}
          value={kind}
          venueId={venueId}
          onChange={(next) => setValue('kind', next)}
        />
      ) : null}
      {step === 2 ? (
        <PurposeStep
          options={purposeOptions(t, isOn)}
          value={purpose}
          onChange={(next) => setValue('purpose', next)}
        />
      ) : null}
      {pairing ? (
        <PairCameraStep
          venueId={venueId}
          purpose={pairing}
          onJoined={open}
          onUseAdded={() => setByHand(true)}
        />
      ) : null}
      {step === STEPS.length && !pairing ? (
        <DetailsStep
          control={control}
          setValue={setValue}
          venueId={venueId}
          kind={kind}
          purpose={purpose}
        />
      ) : null}
      <ActionError message={cameras.error} testID="venue-smart-camera-save-error" />
      {step > 1 || next ? (
        <PinnedActions>
          <XStack gap={12}>
            {step > 1 ? (
              <YStack flex={1}>
                <DuncitButton
                  testID="venue-smart-camera-back"
                  label={t('venueSmartCameras.common.back')}
                  variant="outline"
                  fullWidth
                  onPress={() => {
                    setByHand(false);
                    setStep(step - 1);
                  }}
                />
              </YStack>
            ) : null}
            {next ? (
              <YStack flex={1}>
                <DuncitButton
                  testID="venue-smart-camera-next"
                  label={t(
                    step === STEPS.length
                      ? 'venueSmartCameras.cameras.add.save'
                      : 'venueSmartCameras.common.next',
                  )}
                  fullWidth
                  disabled={step < STEPS.length && !ready}
                  loading={cameras.busy}
                  onPress={step === STEPS.length ? () => void save() : () => setStep(step + 1)}
                />
              </YStack>
            ) : null}
          </XStack>
        </PinnedActions>
      ) : null}
    </YStack>
  );
}

/** Venue Smart: add a camera in three plain steps — what kind, what it watches, then its QR or its details. */
export function AddCameraScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  return (
    <VenueSmartPage
      title={t('venueSmartCameras.cameras.add.title')}
      testID="venue-smart-add-camera-screen"
      on={anyVenueCameraOn(isOn)}
    >
      {(venueId) => <AddCameraFlow venueId={venueId} />}
    </VenueSmartPage>
  );
}
