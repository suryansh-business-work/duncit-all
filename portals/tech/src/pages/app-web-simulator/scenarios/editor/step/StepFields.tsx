import type { ReactNode } from 'react';
import type { Control } from 'react-hook-form';
import { Grid } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import type { Translate } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf, type KeyMap } from '../../../shared/labels';
import { DIRECTION_KEY, STATE_KEY, type StepField } from './actions';
import type { StepForm } from './step.types';
import TargetFields from './TargetFields';

type Draw = (control: Control<StepForm>, t: Translate) => ReactNode;

const cell = (children: ReactNode) => <Grid size={{ xs: 12, sm: 6 }}>{children}</Grid>;

const text =
  (name: 'url' | 'value' | 'key' | 'media_id', labelKey: string, hintKey: string): Draw =>
  (control, t) =>
    cell(<RhfTextField control={control} name={name} label={t(labelKey)} hint={t(hintKey)} />);

const number =
  (name: 'distance' | 'dx' | 'dy' | 'ms' | 'index' | 'timeout_ms', labelKey: string, hintKey: string): Draw =>
  (control, t) =>
    cell(<RhfTextField control={control} name={name} type="number" label={t(labelKey)} hint={t(hintKey)} />);

const choice =
  (name: 'direction' | 'state', labelKey: string, map: KeyMap): Draw =>
  (control, t) =>
    cell(<RhfSelect control={control} name={name} label={t(labelKey)} options={optionsOf(map, t)} />);

const FIELDS: Readonly<Record<StepField, Draw>> = {
  target: (control) => <TargetFields control={control} optional={false} />,
  optionalTarget: (control) => <TargetFields control={control} optional />,
  url: text('url', 'simulatorStudio.step.url', 'simulatorStudio.step.urlHint'),
  value: text('value', 'simulatorStudio.step.value', 'simulatorStudio.step.valueHint'),
  key: text('key', 'simulatorStudio.step.key', 'simulatorStudio.step.keyHint'),
  direction: choice('direction', 'simulatorStudio.step.direction', DIRECTION_KEY),
  distance: number('distance', 'simulatorStudio.step.distance', 'simulatorStudio.step.distanceHint'),
  dx: number('dx', 'simulatorStudio.step.dx', 'simulatorStudio.step.dxHint'),
  dy: number('dy', 'simulatorStudio.step.dy', 'simulatorStudio.step.dyHint'),
  ms: number('ms', 'simulatorStudio.step.ms', 'simulatorStudio.step.msHint'),
  state: choice('state', 'simulatorStudio.step.state', STATE_KEY),
  checked: (control, t) => cell(<RhfSwitch control={control} name="checked" label={t('simulatorStudio.step.checked')} />),
  index: number('index', 'simulatorStudio.step.tabIndex', 'simulatorStudio.step.tabIndexHint'),
  media_id: text('media_id', 'simulatorStudio.step.mediaId', 'simulatorStudio.step.mediaIdHint'),
  timeout_ms: number('timeout_ms', 'simulatorStudio.step.timeout', 'simulatorStudio.step.timeoutHint'),
};

interface Props {
  control: Control<StepForm>;
  fields: readonly StepField[];
}

/** The fields one action needs, and no others. */
export default function StepFields({ control, fields }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      {fields.map((field) => (
        <FieldCell key={field} draw={FIELDS[field]} control={control} t={t} />
      ))}
    </>
  );
}

function FieldCell({ draw, control, t }: Readonly<{ draw: Draw; control: Control<StepForm>; t: Translate }>) {
  return draw(control, t);
}
