import { useMemo } from 'react';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { Alert, Stack, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import FormGrid, { Cell } from '../../settings/forms/FormGrid';
import { resolverOf, useRuleMessages } from '../../settings/forms/rules';
import { pixels } from '../../shared/format';
import { BROWSER_KEY, NETWORK_KEY, optionsOf } from '../../shared/labels';
import DevicePreview from '../DevicePreview';
import { CATEGORY_KEY, FRAME_KEY } from '../labels';
import { SAFE_AREA_MAX, SCALE, SIDE, deviceSchema, type DeviceForm } from './device.types';

interface Props {
  initial: DeviceForm;
  busy: boolean;
  onSubmit: (values: DeviceForm) => void;
  onCancel: () => void;
}

const numberBox = (min: number, max: number, step = 1) => ({ htmlInput: { min, max, step } });
const SIDE_BOX = numberBox(SIDE.min, SIDE.max);
const SCALE_BOX = numberBox(SCALE.min, SCALE.max, 0.1);
const SAFE_BOX = numberBox(0, SAFE_AREA_MAX);

/** The device as it is being described: what is typed is what is drawn. */
function LivePreview({ control }: Readonly<{ control: Control<DeviceForm> }>) {
  const { t } = useTranslation();
  const [width, height, frame] = useWatch({ control, name: ['width', 'height', 'frame'] });
  // A number box holds text while it is being typed in.
  const [w, h] = [Number(width), Number(height)];
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <DevicePreview width={w} height={h} frame={frame} size={10} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('simulatorAdmin.devices.previewSize', { vars: { size: pixels(w, h) } })}
      </Typography>
    </Stack>
  );
}

/** Everything that makes one device: its size, its browser and how it presents itself. */
export default function DeviceFormBody({ initial, busy, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const messages = useRuleMessages();
  const schema = useMemo(
    () =>
      deviceSchema({
        ...messages,
        key: t('simulatorAdmin.rules.key'),
        locale: t('simulatorAdmin.devices.localeInvalid'),
        timezone: t('simulatorAdmin.devices.timezoneInvalid'),
        scale: t('simulatorAdmin.devices.scaleInvalid', { vars: { min: SCALE.min, max: SCALE.max } }),
      }),
    [messages, t],
  );
  const { control, handleSubmit } = useForm<DeviceForm, unknown, DeviceForm>({ resolver: resolverOf(schema), defaultValues: initial });

  return (
    <FormGrid onSubmit={handleSubmit(onSubmit)} submitLabel={t('shell.common.save')} busy={busy} onCancel={onCancel}>
      <Cell wide>
        <Alert severity="info">{t('simulatorAdmin.devices.emulationNote')}</Alert>
      </Cell>
      <Cell wide>
        <LivePreview control={control} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="name" label={t('shell.common.name')} required />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="key" label={t('simulatorAdmin.common.key')} hint={t('simulatorAdmin.common.keyHint')} required />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="vendor" label={t('simulatorAdmin.devices.vendor')} />
      </Cell>
      <Cell>
        <RhfSelect control={control} name="category" label={t('simulatorAdmin.devices.kind')} options={optionsOf(CATEGORY_KEY, t)} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="width" type="number" label={t('simulatorAdmin.devices.width')} hint={t('simulatorAdmin.devices.cssPixels')} slotProps={SIDE_BOX} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="height" type="number" label={t('simulatorAdmin.devices.height')} hint={t('simulatorAdmin.devices.cssPixels')} slotProps={SIDE_BOX} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="scale" type="number" label={t('simulatorAdmin.devices.scale')} hint={t('simulatorAdmin.devices.scaleHint')} slotProps={SCALE_BOX} />
      </Cell>
      <Cell>
        <RhfSelect control={control} name="frame" label={t('simulatorAdmin.devices.frameLabel')} hint={t('simulatorAdmin.devices.frameHint')} options={optionsOf(FRAME_KEY, t)} />
      </Cell>
      <Cell>
        <RhfSelect control={control} name="browser" label={t('simulatorAdmin.devices.browser')} options={optionsOf(BROWSER_KEY, t)} />
      </Cell>
      <Cell>
        <RhfSelect control={control} name="network_profile" label={t('simulatorAdmin.devices.network')} options={optionsOf(NETWORK_KEY, t)} />
      </Cell>
      <Cell>
        <RhfSwitch control={control} name="touch" label={t('simulatorAdmin.devices.touch')} hint={t('simulatorAdmin.devices.touchHint')} />
      </Cell>
      <Cell>
        <RhfSwitch control={control} name="mobile" label={t('simulatorAdmin.devices.mobile')} hint={t('simulatorAdmin.devices.mobileHint')} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="locale" label={t('simulatorAdmin.devices.locale')} hint={t('simulatorAdmin.devices.localeHint')} required />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="timezone" label={t('simulatorAdmin.devices.timezone')} hint={t('simulatorAdmin.devices.timezoneHint')} required />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="safe_area_top" type="number" label={t('simulatorAdmin.devices.safeTop')} hint={t('simulatorAdmin.devices.cssPixels')} slotProps={SAFE_BOX} />
      </Cell>
      <Cell>
        <RhfTextField control={control} name="safe_area_bottom" type="number" label={t('simulatorAdmin.devices.safeBottom')} hint={t('simulatorAdmin.devices.cssPixels')} slotProps={SAFE_BOX} />
      </Cell>
      <Cell wide>
        <RhfTextField control={control} name="user_agent" label={t('simulatorAdmin.devices.userAgent')} hint={t('simulatorAdmin.devices.userAgentHint')} multiline />
      </Cell>
    </FormGrid>
  );
}
