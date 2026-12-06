import { Card, CardContent, Stack, Typography } from '@mui/material';
import TimelineIcon from '@mui/icons-material/Timeline';
import { useTranslation } from '@duncit/shell';
import { VerificationLogsTable } from '@duncit/verification/logs';

import UserVerificationsSection from './UserVerificationsSection';

/**
 * User Management › user › Verification: the rows to review, then this person's
 * verification trail (vendor checks, ₹1 bank checks, past reviews) from
 * @duncit/verification — the same table Onboarding › Verification › Logs shows.
 */
export default function UserVerificationTab({ userId }: Readonly<{ userId: string }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <UserVerificationsSection userId={userId} />
      <Card>
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
            <TimelineIcon color="primary" fontSize="small" />
            <Typography variant="subtitle1">{t('admin.verification.logsTitle')}</Typography>
          </Stack>
          <VerificationLogsTable userId={userId} tableId="admin-user-verification-logs" />
        </CardContent>
      </Card>
    </Stack>
  );
}
