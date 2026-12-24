import type { ReactNode } from 'react';
import { UploadDefaultsProvider, useUploadDefaults } from '../../../src/layout/uploadDefaults';

function Readout() {
  return <output data-testid="upload-defaults">{JSON.stringify(useUploadDefaults())}</output>;
}

/** A page inside the shell's provider, with a readout of the console and playlist it told the "Add upload" button about. */
export const withUploadProbe = (page: ReactNode) => (
  <UploadDefaultsProvider>
    {page}
    <Readout />
  </UploadDefaultsProvider>
);
