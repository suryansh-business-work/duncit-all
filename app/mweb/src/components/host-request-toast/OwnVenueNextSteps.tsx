import { useState } from 'react';
import { Stack } from '@mui/material';
import EditLocationAltIcon from '@mui/icons-material/EditLocationAlt';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { DuncitButton } from '@duncit/buttons';

import { useTranslation } from '../../i18n/useTranslation';
import HostQuickResubmit from './HostQuickResubmit';

interface Props {
  podId: string;
  /** Opens the venue's details to correct, or another of the host's venues. */
  onFix: () => void;
  /** The pod went to a Duncit venue instead. */
  onSent: () => void;
}

/** The two ways on from a rejected own venue. Native twin: OwnVenueNextSteps. */
export default function OwnVenueNextSteps({ podId, onFix, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  return (
    <Stack spacing={1} data-testid="own-venue-next-steps">
      <DuncitButton variant="contained" fullWidth startIcon={<EditLocationAltIcon />} onClick={onFix} data-testid="own-venue-fix">
        {t('mweb.hostVenue.fixAndResend')}
      </DuncitButton>
      <DuncitButton variant="outlined" fullWidth startIcon={<StorefrontIcon />} onClick={() => setPicking(true)} data-testid="own-venue-use-duncit">
        {t('mweb.hostVenue.useDuncit')}
      </DuncitButton>
      {picking && (
        <HostQuickResubmit
          podId={podId}
          update={null}
          note={t('mweb.hostVenue.useDuncitHint')}
          onClose={() => setPicking(false)}
          onSent={() => {
            setPicking(false);
            onSent();
          }}
        />
      )}
    </Stack>
  );
}
