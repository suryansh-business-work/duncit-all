import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { commissionGstNote } from '@duncit/utils';
import { COMMISSION_GST_TERMS } from '../queries';

/** Whether GST sits inside Duncit's commission or is taken from the payout on top of it, as Finance has set it. */
export default function CommissionGstNote() {
  const { t } = useTranslation();
  const { data, error } = useQuery(COMMISSION_GST_TERMS, { fetchPolicy: 'cache-and-network' });

  useEffect(() => {
    if (error) logs.portal['partners-app'].warn('CommissionGstNote', 'load', { error });
  }, [error]);

  const note = commissionGstNote(data?.commissionGstTerms);
  if (!note) return null;
  return (
    <Alert severity={note.onTop ? 'warning' : 'info'} sx={{ mt: 1 }} data-testid="commission-gst-note">
      {t(note.key, { vars: { pct: note.pct } })}
    </Alert>
  );
}
