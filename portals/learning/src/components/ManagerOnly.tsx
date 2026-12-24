import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Button } from '@mui/material';
import { useSession } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { isLearningManager } from '../lib/learning';

/**
 * Pages only Learning managers open. Everyone else sees why instead of a
 * blank page; the server refuses them too, this only spares the round trip.
 * `message` names what is hidden (the team pages say the team); left out, it
 * says plainly that the page is for Learning managers.
 */
export default function ManagerOnly({ children, message }: Readonly<{ children: ReactNode; message?: string }>) {
  const { t } = useTranslation();
  const { roles, loading } = useSession();
  if (loading) return null;
  if (!isLearningManager(roles)) {
    return (
      <Alert
        severity="info"
        action={
          <Button color="inherit" size="small" component={RouterLink} to="/">
            {t('learning.portal.back')}
          </Button>
        }
      >
        {message ?? t('learning.access.managersOnly')}
      </Alert>
    );
  }
  return children;
}
