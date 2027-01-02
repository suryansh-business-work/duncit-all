import { useState } from 'react';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { Box, Typography } from '@mui/material';
import { DarkPatternAuditForm, type DarkPatternAudit, type DarkPatternAuditKeys } from '@duncit/shell';
import { defineDemo } from '../../types';

/** In a portal these are localization keys; here each one is the English line itself. */
const KEYS: DarkPatternAuditKeys = {
  hint: 'Check the apps and sites for dark patterns once a year, then record it here.',
  current: 'The certificate is published.',
  expired: 'The certificate is over a year old and is no longer shown.',
  auditedOn: 'Audited on',
  certifiedBy: 'Certified by',
  certifiedByHint: 'Who signs for the audit.',
  save: 'Publish certificate',
  neededDate: 'Enter the audit date',
  future: 'The date cannot be in the future',
  neededName: 'Enter who certifies it',
};

export const AUDIT_MOCK: DarkPatternAudit = { audited_on: '2026-12-15', certified_by: 'Asha Rao', current: true };

const asWritten = (line: string) => line;

/** The yearly self-audit as the Legal and ecomm portals record it. */
export function DarkPatternAuditDemo(mock: Readonly<DarkPatternAudit>) {
  const [sent, setSent] = useState('');
  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Box sx={{ maxWidth: 480 }}>
        <DarkPatternAuditForm
          t={asWritten}
          keys={KEYS}
          saved={mock}
          saving={false}
          onSubmit={async (input) => setSent(JSON.stringify(input))}
        />
        {sent && <Typography variant="caption">{sent}</Typography>}
      </Box>
    </LocalizationProvider>
  );
}

export const darkPatternAuditDemo = defineDemo<DarkPatternAudit>({
  id: 'dark-pattern-audit',
  title: 'The yearly dark-pattern self-audit a business publishes',
  note:
    'DarkPatternAuditForm, shared by the Legal and ecomm portals with their own wording. Set current to false to see the lapsed warning, or clear audited_on and press the button to see what the schema refuses.',
  mock: AUDIT_MOCK,
  render: (mock) => <DarkPatternAuditDemo {...mock} />,
});
