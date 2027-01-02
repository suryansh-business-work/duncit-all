import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { grievanceContactCopy } from '@duncit/i18n';
import { GRIEVANCE_OFFICER_SDL, type PublicGrievanceOfficer } from '@duncit/utils';
import { Box, Link, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

const GRIEVANCE_OFFICER = gql(GRIEVANCE_OFFICER_SDL);

/**
 * The Grievance Officer the admin settings name, read before paying. `withLink`
 * adds the way to raise one, for a signed-in reader. Nothing while unnamed.
 */
export default function GrievanceContact({ withLink = false }: Readonly<{ withLink?: boolean }>) {
  const { t } = useTranslation();
  const { data } = useQuery<{ grievanceOfficer: PublicGrievanceOfficer }>(GRIEVANCE_OFFICER);
  const copy = grievanceContactCopy(t, data?.grievanceOfficer);
  if (!copy) return null;
  return (
    <Box data-testid="pay-grievance">
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
        {copy.label}
      </Typography>
      <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>
        {copy.value}
      </Typography>
      {withLink && (
        // A new tab, so a half-filled checkout is still there on the way back.
        <Link href="/support/grievance" target="_blank" rel="noopener" variant="body2" data-testid="pay-grievance-link">
          {copy.raise}
        </Link>
      )}
    </Box>
  );
}
