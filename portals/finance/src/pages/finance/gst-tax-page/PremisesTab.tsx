import { useMemo } from 'react';
import SpecifiedPremisesForm, { type SpecifiedPremisesOutput } from './specified-premises-form';
import { useSaveGstSetup } from './useSaveGstSetup';
import type { GstSetupRow } from './queries';

export default function PremisesTab({ setup }: Readonly<{ setup: GstSetupRow }>) {
  const { busy, errorMessage, submit } = useSaveGstSetup();
  const values = useMemo(
    () => ({
      tariff_threshold: String(setup.specified_premises.tariff_threshold),
      restaurant_rate: String(setup.specified_premises.restaurant_rate),
    }),
    [setup]
  );
  const save = (output: SpecifiedPremisesOutput) => submit({ specified_premises: output });
  return <SpecifiedPremisesForm values={values} busy={busy} errorMessage={errorMessage} onSubmit={save} />;
}
