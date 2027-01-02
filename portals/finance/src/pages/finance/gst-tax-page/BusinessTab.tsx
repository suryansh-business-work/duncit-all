import { useMemo } from 'react';
import BusinessDetailsForm from './business-details-form';
import { useSaveGstSetup } from './useSaveGstSetup';
import type { GstSetupRow } from './queries';

export default function BusinessTab({ setup }: Readonly<{ setup: GstSetupRow }>) {
  const { busy, errorMessage, submit } = useSaveGstSetup();
  const values = useMemo(
    () => ({ legal_name: setup.legal_name, gstin: setup.gstin, tan: setup.tan, address: setup.address }),
    [setup]
  );
  return <BusinessDetailsForm values={values} busy={busy} errorMessage={errorMessage} onSubmit={submit} />;
}
