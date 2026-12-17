import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack, YStack } from 'tamagui';
import {
  addVenueCameraDefaults,
  makeAddVenueCameraSchema,
  toVenueCameraInput,
} from '@duncit/forms/schemas';
import { anyVenueCameraOn } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StepProgressBar } from '@/components/StepProgressBar';
import { VenueCameraKind, VenueCameraPurpose } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { rememberCameraSignIn } from '@/venueSmart/cameras/cameraSignIn';

import { ActionError } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { DetailsStep, KindStep, PurposeStep } from './AddCameraSteps';
import {
  CAMERA_INPUT_DEFAULTS,
  kindOptions,
  purposeOptions,
  type AddCameraValues,
} from './cameraCopy';
import { CAMERA_SIGN_IN_DEFAULTS, cameraSignInSchema } from './cameraSignIn.types';
import { SaveVenueSmartCameraDocument } from './queries';

const STEPS = ['kind', 'purpose', 'details'] as const;

/** The three steps of adding a camera, as one form; saving opens the new camera to draw its line or zones. */
function AddCameraFlow({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [step, setStep] = useState(1);
  const action = useVenueSmartAction('saveCamera', t('venueSmartCameras.common.saveFailed'));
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
  const ready = step === 1 ? kind !== null && kind !== 'THIS_PHONE' : purpose !== null;

  // The sign-in is kept on this phone first (Venue Studio); the camera's input never carries it.
  const save = handleSubmit(async (values) => {
    const saved = await action.run(async () => {
      if (!(await rememberCameraSignIn(values))) {
        throw new Error(t('venueSmartCameras.cameras.form.signInNotKept'));
      }
      return graphqlRequest(
        SaveVenueSmartCameraDocument,
        { input: toVenueCameraInput(values, venueId, CAMERA_INPUT_DEFAULTS) },
        { auth: true },
      );
    });
    if (saved) navigation.replace('VenueSmartCamera', { id: saved.saveVenueCameraSource.id });
  });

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
      {step === 3 ? (
        <DetailsStep
          control={control}
          setValue={setValue}
          venueId={venueId}
          kind={kind}
          purpose={purpose}
        />
      ) : null}
      <ActionError message={action.error} testID="venue-smart-camera-save-error" />
      <XStack gap={12}>
        {step > 1 ? (
          <YStack flex={1}>
            <DuncitButton
              testID="venue-smart-camera-back"
              label={t('venueSmartCameras.common.back')}
              variant="outline"
              fullWidth
              onPress={() => setStep(step - 1)}
            />
          </YStack>
        ) : null}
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
            loading={action.busy}
            onPress={step === STEPS.length ? () => void save() : () => setStep(step + 1)}
          />
        </YStack>
      </XStack>
    </YStack>
  );
}

/** Venue Smart: add a camera in three plain steps — what kind, what it watches, its name and device. */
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
