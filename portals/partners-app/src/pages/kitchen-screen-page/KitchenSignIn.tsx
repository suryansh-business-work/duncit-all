import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import LocalDiningIcon from '@mui/icons-material/LocalDining';
import RamenDiningIcon from '@mui/icons-material/RamenDining';
import SoupKitchenIcon from '@mui/icons-material/SoupKitchen';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError, venueKitchenRoleLabel, type VenueKitchenRole, type VenueKitchenSession } from '@duncit/utils';
import { SIGN_IN_VENUE_KITCHEN, VENUE_KITCHEN_SCREEN } from './kitchen.documents';
import { KitchenSignInForm, type KitchenSignInValues } from './kitchen-sign-in';

interface Props {
  venueId: string;
  role: VenueKitchenRole;
  /** Shown above the form when the screen was signed out from elsewhere. */
  notice?: string | null;
  onSignedIn: (session: VenueKitchenSession) => void;
}

const LOGGER = logs.portal['partners-app'];

/** The hero's icons are drawn at the theme's h2 size, readable across a kitchen. */
const HERO_ICON = { fontSize: (theme: Theme) => theme.typography.h2.fontSize };

/** A plate of food icons around the venue's name: this screen is for the kitchen, and should look it. */
function FoodHero({ venueName, role }: Readonly<{ venueName: string; role: string }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center' }}>
      <Stack direction="row" spacing={2} aria-hidden sx={{ color: 'primary.main' }}>
        <RamenDiningIcon sx={HERO_ICON} />
        <SoupKitchenIcon sx={HERO_ICON} />
        <LocalDiningIcon sx={HERO_ICON} />
      </Stack>
      <Typography variant="h3" component="h1" sx={{ fontWeight: 'fontWeightBold' }}>
        {venueName}
      </Typography>
      <Typography variant="h5" color="primary">
        {t('venueFoodOwner.board.roleScreen', { vars: { role } })}
      </Typography>
      <Typography variant="h6" color="text.secondary">
        {t('venueFoodOwner.board.signInIntro')}
      </Typography>
    </Stack>
  );
}

/**
 * The screen link's sign-in: the venue and role it is for, then the e-mail
 * and password the owner set. A link with no login yet, or for no venue, says
 * so instead of offering a form that could only fail.
 */
export default function KitchenSignIn({ venueId, role, notice = null, onSignedIn }: Readonly<Props>) {
  const { t } = useTranslation();
  const [apiError, setApiError] = useState<string | null>(null);
  const { data, loading, error, refetch } = useQuery(VENUE_KITCHEN_SCREEN, { variables: { venue_id: venueId, role } });
  const [signIn, signingIn] = useMutation(SIGN_IN_VENUE_KITCHEN);
  const screen = data?.venueKitchenScreen;

  const submit = async (values: KitchenSignInValues) => {
    setApiError(null);
    try {
      const res = await signIn({ variables: { input: { venue_id: venueId, role, email: values.email, password: values.password } } });
      if (res.data?.signInVenueKitchen) onSignedIn(res.data.signInVenueKitchen);
    } catch (failure) {
      setApiError(parseApiError(failure));
    }
  };

  let body;
  if (loading && !data) {
    body = <CircularProgress size={64} sx={{ alignSelf: 'center' }} aria-label={t('venueFoodOwner.common.loading')} />;
  } else if (error) {
    body = (
      <Alert
        severity="error"
        sx={{ typography: 'h6' }}
        action={
          <DuncitButton
            color="inherit"
            size="large"
            onClick={() => fireAndForget(refetch(), LOGGER, 'kitchen-screen', 'screen.retry')}
          >
            {t('venueFoodOwner.common.retry')}
          </DuncitButton>
        }
      >
        {parseApiError(error)}
      </Alert>
    );
  } else if (screen) {
    body = (
      <>
        <FoodHero venueName={screen.venue_name} role={venueKitchenRoleLabel(t, role)} />
        {notice && (
          <Alert severity="info" sx={{ typography: 'h6' }} data-testid="kitchen-signed-out">
            {notice}
          </Alert>
        )}
        {screen.ready ? (
          <KitchenSignInForm busy={signingIn.loading} apiError={apiError} onSubmit={submit} />
        ) : (
          <Alert severity="warning" sx={{ typography: 'h6' }} data-testid="kitchen-not-ready">
            {t('venueFoodOwner.board.notReady')}
          </Alert>
        )}
      </>
    );
  } else {
    body = (
      <Alert severity="warning" sx={{ typography: 'h6' }} data-testid="kitchen-not-found">
        {t('venueFoodOwner.board.notFound')}
      </Alert>
    );
  }

  return (
    <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100vh', p: 2 }}>
      <Paper variant="outlined" sx={{ width: '100%', maxWidth: (theme) => theme.breakpoints.values.sm, p: { xs: 3, md: 5 }, borderRadius: 3 }}>
        <Stack spacing={4} data-testid="kitchen-sign-in">
          {body}
        </Stack>
      </Paper>
    </Box>
  );
}
