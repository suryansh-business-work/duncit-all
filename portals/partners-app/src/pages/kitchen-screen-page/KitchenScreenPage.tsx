import { useCallback, useState } from 'react';
import { useParams } from 'react-router';
import { Alert, Box } from '@mui/material';
import { PageErrorBoundary, useTranslation } from '@duncit/shell';
import { venueKitchenRoleFromParam, type VenueKitchenRole } from '@duncit/utils';
import KitchenBoard from './KitchenBoard';
import KitchenSignIn from './KitchenSignIn';
import { useKitchenSession } from './useKitchenSession';

/** One venue's screen for one role: its sign-in until it holds a session, then the board. */
function KitchenScreen({ venueId, role }: Readonly<{ venueId: string; role: VenueKitchenRole }>) {
  const { t } = useTranslation();
  const { session, save, clear } = useKitchenSession(venueId, role);
  const [endedElsewhere, setEndedElsewhere] = useState(false);

  const onSessionEnded = useCallback(() => {
    clear();
    setEndedElsewhere(true);
  }, [clear]);

  if (session) {
    return <KitchenBoard session={session} role={role} onSessionEnded={onSessionEnded} onSignOut={clear} />;
  }
  return (
    <KitchenSignIn
      venueId={venueId}
      role={role}
      notice={endedElsewhere ? t('venueFoodOwner.board.signedOut') : null}
      onSignedIn={(signed) => {
        setEndedElsewhere(false);
        save(signed.session);
      }}
    />
  );
}

/**
 * /kitchen/:venueId/:role — a venue's staff order screen, the link the owner
 * copies from Food Orders › Order screens. It stands outside the console's
 * chrome and its sign-in on purpose: the cook at the TV has no Duncit account,
 * only the e-mail and password the owner set for the role. Full width, so a
 * TV shows four columns of orders.
 */
export default function KitchenScreenPage() {
  const { t } = useTranslation();
  const { venueId = '', role: roleParam } = useParams();
  const role = venueKitchenRoleFromParam(roleParam);

  return (
    <PageErrorBoundary>
      <Box component="main" sx={{ minHeight: '100vh', bgcolor: 'background.default', p: { xs: 2, md: 3 } }} data-testid="kitchen-screen">
        {role && venueId ? (
          <KitchenScreen key={`${venueId}-${role}`} venueId={venueId} role={role} />
        ) : (
          <Alert severity="warning" sx={{ typography: 'h5' }} data-testid="kitchen-not-found">
            {t('venueFoodOwner.board.notFound')}
          </Alert>
        )}
      </Box>
    </PageErrorBoundary>
  );
}
