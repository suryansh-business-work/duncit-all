import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Link } from '@mui/material';
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded';

import { STORE_LEGAL_INFO } from '../../graphql/legal';
import { useStoreT } from '../../i18n';
import { paths } from '../../lib/paths';

/** Points every page at the dark-pattern audit certificate, only while one is current. */
export function AuditNotice() {
  const { t } = useStoreT();
  // It sits on every page, so a failed read must stay quiet: signing in re-reads
  // every live query, and one that rejects there would fail the sign-in.
  const { data } = useQuery(STORE_LEGAL_INFO, { errorPolicy: 'ignore' });
  if (!data?.storeLegalInfo?.dark_pattern_audit?.current) return null;
  return (
    <Link component={RouterLink} to={paths.legal} variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px', mt: 2 }}>
      <VerifiedRoundedIcon fontSize="small" />
      {t('ecommStore.footer.auditNotice')}
    </Link>
  );
}
