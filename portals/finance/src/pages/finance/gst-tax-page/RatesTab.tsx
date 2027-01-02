import { useMemo } from 'react';
import type { GstPaymentType } from '@duncit/gql-types';
import GstRatesForm, { type GstRatesOutput } from './gst-rates-form';
import { useSaveGstSetup } from './useSaveGstSetup';
import type { GstSetupRow } from './queries';

export default function RatesTab({ setup }: Readonly<{ setup: GstSetupRow }>) {
  const { busy, errorMessage, submit } = useSaveGstSetup();
  const values = useMemo(
    () => ({
      types: setup.types.map(({ type, enabled, rate }) => ({ type, enabled, rate: String(rate) })),
      valid_slabs: setup.valid_slabs.join(', '),
      commission_sac: setup.commission_sac,
      commission_gst_on_top: setup.commission_gst_on_top,
    }),
    [setup]
  );
  const notApplied = useMemo(() => setup.types.filter((row) => !row.applied).map((row) => row.type), [setup]);
  const save = (output: GstRatesOutput) =>
    submit({
      types: output.types.map((row) => ({ ...row, type: row.type as GstPaymentType })),
      valid_slabs: output.valid_slabs,
      commission_sac: output.commission_sac,
      commission_gst_on_top: output.commission_gst_on_top,
    });
  return <GstRatesForm values={values} notApplied={notApplied} busy={busy} errorMessage={errorMessage} onSubmit={save} />;
}
