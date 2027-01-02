import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Box } from '@mui/material';
import { venueChatPath, type PendingVenueRequest } from '@duncit/utils';

import { useTranslation } from '../../i18n/useTranslation';
import { useUserInfo } from '../../user-info/useUserInfo';
import ErrorBoundary from '../ErrorBoundary';
import HostRequestToast from '../host-request-toast';
import ToastStack from './ToastStack';
import VenueRequestCard from './VenueRequestCard';
import { useVenueLook } from './look';
import { useVenueRequests } from './useVenueRequests';

/** The page that already lists every request: the card stays out of its way. */
const REQUESTS_PAGE = /^\/venues\/(event-requests|slot-requests)\/?$/;

const SCREEN_READER_ONLY = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;

/** The venue's chat answers an offer; a request from before offers is answered on the requests page. */
const requestPath = (request: PendingVenueRequest) =>
  request.offer ? venueChatPath(request.pod_id) : `/venues/event-requests?venue=${encodeURIComponent(request.venue_id)}`;

function VenueRequests() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { me } = useUserInfo();
  const enabled = !!me?.roles.includes('VENUE_OWNER') && !REQUESTS_PAGE.test(pathname);
  const requests = useVenueRequests(enabled);
  const onOpen = useCallback((request: PendingVenueRequest) => navigate(requestPath(request)), [navigate]);
  const count = requests.length;
  const look = useVenueLook();
  const many = t('mweb.venueRequestToast.titleMany', { vars: { count } });
  const title = count === 1 ? t('mweb.venueRequestToast.titleOne') : many;

  if (!enabled) return null;
  return (
    <>
      {/* Mounted before the first request, so its arrival is announced. */}
      <Box role="status" sx={SCREEN_READER_ONLY}>
        {count ? title : ''}
      </Box>
      {count > 0 && <VenueRequestCard look={look} title={title} requests={requests} pathname={pathname} onOpen={onOpen} />}
    </>
  );
}

/**
 * The waiting cards at the foot of the page: the venue owner's booking requests
 * on every page, and above them, on a home page, what the host has to hear about
 * their own requests.
 */
export default function VenueRequestToast() {
  return (
    <ToastStack>
      <ErrorBoundary>
        <HostRequestToast />
      </ErrorBoundary>
      <ErrorBoundary>
        <VenueRequests />
      </ErrorBoundary>
    </ToastStack>
  );
}
