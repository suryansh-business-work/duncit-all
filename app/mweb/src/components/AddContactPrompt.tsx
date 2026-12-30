import { useState } from 'react';
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded';
import PhoneIphoneRoundedIcon from '@mui/icons-material/PhoneIphoneRounded';
import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import type { ContactChannel } from '@duncit/utils';
import ChangeContactDialog from '../pages/account-page/contact-change/ChangeContactDialog';

interface Props {
  channel: ContactChannel;
  label: string;
  testId: string;
  /** A line above the button saying what adding it unlocks. */
  hint?: string;
  id?: string;
  /** Told once the address or number is stored on the account. */
  onAdded?: () => void;
}

/**
 * The way out of a feature that needs a contact the account does not hold: the
 * profile's own add-and-prove dialog, opened where the member already is.
 * Native twin: components/contact-change/AddContactButton.
 */
export default function AddContactPrompt({ channel, label, testId, hint, id, onAdded }: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  const Icon = channel === 'EMAIL' ? MailOutlineRoundedIcon : PhoneIphoneRoundedIcon;

  return (
    <Stack id={id} spacing={1} sx={{ alignItems: 'flex-start' }}>
      {hint && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {hint}
        </Typography>
      )}
      <DuncitButton data-testid={testId} variant="outlined" startIcon={<Icon />} onClick={() => setOpen(true)}>
        {label}
      </DuncitButton>
      <ChangeContactDialog
        channel={open ? channel : null}
        snapshot={{}}
        onClose={() => setOpen(false)}
        onSaved={() => onAdded?.()}
      />
    </Stack>
  );
}
