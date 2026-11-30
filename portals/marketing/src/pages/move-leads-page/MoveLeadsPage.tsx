import { Alert, Stack } from '@mui/material';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { canMoveLeads } from '../leads-shared/roles';
import MoveLeadsWorkspace from './MoveLeadsWorkspace';

/**
 * Marketing › Tools › Move leads: CRM leads filed under the wrong lead type —
 * a host saved as a venue lead, a creator saved as a community — moved to the
 * type they really are. The server holds the same role gate; this page only
 * spares a person without it a list they could not act on.
 */
export default function MoveLeadsPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="move-leads-page">
      <PageHeader title={t('marketing.moveLeads.title')} subtitle={t('marketing.moveLeads.subtitle')} />
      {canMoveLeads(user?.roles) ? (
        <MoveLeadsWorkspace />
      ) : (
        <Alert severity="info" data-testid="move-leads-not-allowed">
          {t('marketing.moveLeads.notAllowed')}
        </Alert>
      )}
    </Stack>
  );
}
