import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { WaPairingForm, type WaPairingFormValues } from '@duncit/forms';
import { CRM_WA_GEN_BUNDLE, flattenCatalogue } from '@duncit/i18n';
import { defineDemo } from '../../types';

const TEXT = flattenCatalogue(CRM_WA_GEN_BUNDLE);

/** The shipped English — what the CRM and Agents portals' t() answers. */
const t = (key: string) => TEXT[key] ?? key;

function WaPairingDemo({ mock }: Readonly<{ mock: { error: string } }>) {
  const [sent, setSent] = useState<WaPairingFormValues | null>(null);
  return (
    <Stack spacing={1.5}>
      <WaPairingForm t={t} hasCode={!!sent} error={sent ? null : mock.error || null} onSubmit={setSent} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {JSON.stringify(sent)}
      </Typography>
    </Stack>
  );
}

export const waPairingDemo = defineDemo<{ error: string }>({
  id: 'wa-pairing',
  title: 'Link WhatsApp with a code',
  note: 'Type a number with its country code: the line underneath is the digits the portal sends. Too short, and the form refuses.',
  mock: { error: '' },
  render: (mock) => <WaPairingDemo mock={mock} />,
});
