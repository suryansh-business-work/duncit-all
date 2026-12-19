import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, AlertTitle, LinearProgress, Stack, Typography } from '@mui/material';
import type { VenueCameraKind, VenueCameraPurpose } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { isVenueNetworkCameraKind } from '@duncit/utils';
import { useFloorCopy } from '../../../common/copy';
import type { ChoiceOption } from '../../cameraCopy';
import ChoiceList from '../../ChoiceList';
import DevicePicker from '../../DevicePicker';
import NetworkFields from '../../NetworkFields';
import PairCameraStep from '../../PairCameraStep';
import { addVenueCameraDefaults, makeAddVenueCameraSchema, VENUE_CAMERA_TEXT_MAX, type AddCameraValues } from './add-camera.types';

const TOTAL = 3;

interface Props {
  venueId: string;
  devicesOn: boolean;
  kinds: readonly ChoiceOption<VenueCameraKind>[];
  purposes: readonly ChoiceOption<VenueCameraPurpose>[];
  busy: boolean;
  onSubmit: (values: AddCameraValues) => Promise<void>;
  /** Another phone scanned its QR: its camera, already set up. */
  onJoined: (cameraId: string) => void;
  onCancel: () => void;
}

/**
 * The three steps of adding a camera as one form: what kind, what it watches,
 * then its name, door, device and address. Another phone needs no form: its
 * last step is one QR to scan (PairCameraStep).
 */
export default function AddCameraForm({ venueId, devicesOn, kinds, purposes, busy, onSubmit, onJoined, onCancel }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const [step, setStep] = useState(1);
  /** The owner would rather pick a phone that joined earlier than show a QR. */
  const [byHand, setByHand] = useState(false);
  const schema = useMemo(() => makeAddVenueCameraSchema<VenueCameraKind, VenueCameraPurpose>(t), [t]);
  const { control, handleSubmit, setValue } = useForm<AddCameraValues>({ resolver: zodResolver(schema), defaultValues: addVenueCameraDefaults<VenueCameraKind, VenueCameraPurpose>() });
  const [kind, purpose] = useWatch({ control, name: ['kind', 'purpose'] });
  const ready = step === 1 ? kind !== null : purpose !== null;
  const pairing = step === TOTAL && kind === 'PHONE' && !byHand ? purpose : null;
  const back = () => {
    setByHand(false);
    setStep(step - 1);
  };
  const network = isVenueNetworkCameraKind(kind);
  const stepLabel = t('venueSmartCameras.cameras.add.stepOf', { vars: { step, total: TOTAL } });
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="add-camera-form">
      <LinearProgress variant="determinate" value={(step / TOTAL) * 100} aria-label={stepLabel} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="add-camera-step">
        {stepLabel}
      </Typography>
      {step === 1 ? (
        <ChoiceList label={t('venueSmartCameras.cameras.add.kindQuestion')} options={kinds} value={kind} onChange={(next) => setValue('kind', next)} testId="add-camera-kind" />
      ) : null}
      {step === 2 && purposes.length === 0 ? (
        <Alert severity="info" data-testid="add-camera-purpose-off">
          <AlertTitle>{t('venueSmartCameras.cameras.add.countingOff')}</AlertTitle>
          {t('venueSmart.off.body')}
        </Alert>
      ) : null}
      {step === 2 && purposes.length > 0 ? (
        <ChoiceList label={t('venueSmartCameras.cameras.add.purposeQuestion')} options={purposes} value={purpose} onChange={(next) => setValue('purpose', next)} testId="add-camera-purpose" />
      ) : null}
      {pairing ? <PairCameraStep venueId={venueId} purpose={pairing} onJoined={onJoined} onUseAdded={() => setByHand(true)} /> : null}
      {step === TOTAL && !pairing ? (
        <Stack spacing={1}>
          <RhfTextField control={control} name="name" label={t('venueSmartCameras.cameras.form.name')} hint={t('venueSmartCameras.cameras.form.nameHint')} required slotProps={{ htmlInput: { maxLength: VENUE_CAMERA_TEXT_MAX } }} />
          {purpose === 'ENTRY' ? (
            <RhfTextField control={control} name="door" label={t('venueSmartCameras.cameras.form.door')} hint={t('venueSmartCameras.cameras.form.doorHint')} slotProps={{ htmlInput: { maxLength: VENUE_CAMERA_TEXT_MAX } }} />
          ) : null}
          <Controller
            control={control}
            name="device_id"
            render={({ field, fieldState }) => (
              <DevicePicker
                venueId={venueId}
                devicesOn={devicesOn}
                labelKey={network ? 'venueSmartCameras.cameras.form.runsOn' : 'venueSmartCameras.cameras.form.filmsWith'}
                value={field.value}
                onChange={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />
          {network ? <NetworkFields control={control} setValue={setValue} kind={kind} adding /> : null}
        </Stack>
      ) : null}
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={step > 1 ? back : onCancel} disabled={busy} data-testid="add-camera-back">
          {t(step > 1 ? 'venueSmartCameras.common.back' : 'venueSmartCameras.common.cancel')}
        </DuncitButton>
        {step < TOTAL ? (
          <DuncitButton variant="contained" disabled={!ready} onClick={() => setStep(step + 1)} data-testid="add-camera-next">
            {t('venueSmartCameras.common.next')}
          </DuncitButton>
        ) : null}
        {step === TOTAL && !pairing ? (
          <DuncitButton type="submit" variant="contained" disabled={busy} data-testid="add-camera-save">
            {t('venueSmartCameras.cameras.add.save')}
          </DuncitButton>
        ) : null}
      </Stack>
    </Stack>
  );
}
