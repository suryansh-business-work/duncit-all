import { ApolloProvider } from '@apollo/client/react';
import { Alert, Box } from '@mui/material';
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { PageErrorBoundary, redirectPathFromLocation, useTranslation } from '@duncit/shell';
import { STUDIO_CONNECT_PATH, STUDIO_LOGIN_PATH } from '../../config/studio-connect-config';
import { studioRuntime } from '../../studio-runtime';
import ConsentPanel from '../connect/ConsentPanel';

/**
 * The consent screen for a partner studio connector. The server's /authorize
 * sends a partner here with `?request=<id>`; signed out, they go to the
 * partner sign-in, which brings them back with the request. Only this panel
 * lives here, on the partner session: no console chrome and no other screen.
 */
function StudioConsent() {
  const { t } = useTranslation();
  const location = useLocation();
  const [params] = useSearchParams();
  const requestId = params.get('request');
  if (requestId && !studioRuntime.session.getToken()) {
    const redirect = encodeURIComponent(redirectPathFromLocation(location));
    return <Navigate to={`${STUDIO_LOGIN_PATH}?redirect=${redirect}`} replace />;
  }
  return (
    <Box component="main" sx={{ display: 'flex', justifyContent: 'center', p: { xs: 2, sm: 4 } }}>
      <PageErrorBoundary>
        {requestId ? (
          <ConsentPanel key={requestId} requestId={requestId} studio />
        ) : (
          <Alert severity="warning" data-testid="mcp-studio-no-request">
            {t('mcp.consent.loadFailed')}
          </Alert>
        )}
      </PageErrorBoundary>
    </Box>
  );
}

export default function StudioConnectRoutes() {
  const { LoginPage } = studioRuntime;
  return (
    <ApolloProvider client={studioRuntime.apolloClient}>
      <Routes>
        <Route index element={<StudioConsent />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to={STUDIO_CONNECT_PATH} replace />} />
      </Routes>
    </ApolloProvider>
  );
}
