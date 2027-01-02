import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Box } from '@mui/material';
import { STUDIO_OPTIONS_ENTRY } from '@duncit/utils';

import { useUserInfo } from '../../user-info/useUserInfo';
import VenueRequestCard from '../venue-request-toast/VenueRequestCard';
import HostRequestSheet from './HostRequestSheet';
import { useHostLook, type HostRow } from './useHostLook';
import { useHostRequests } from './useHostRequests';

/** The home pages: the member's, the host studio's and its dashboard. */
const HOME_PATHS: ReadonlySet<string> = new Set(['/', STUDIO_OPTIONS_ENTRY.HOST.path, '/host/dashboard']);

const SCREEN_READER_ONLY = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;

/**
 * What the host has to hear about their venue requests — countered, rejected or
 * cancelled by the clock — in the same card as the venue's waiting requests, on
 * a home page. Opening one answers it in a sheet, without leaving the page.
 */
export default function HostRequestToast() {
  const { pathname } = useLocation();
  const { me } = useUserInfo();
  const enabled = !!me?.roles.includes('HOST') && HOME_PATHS.has(pathname);
  const rows = useHostRequests(enabled);
  const shown = useHostLook(rows);
  // Kept apart from the rows: answering takes the row away while the sheet is still finishing.
  const [opened, setOpened] = useState<HostRow | null>(null);
  // Leaving home (to the chat, the request page) puts the sheet away for good.
  useEffect(() => {
    if (!enabled) setOpened(null);
  }, [enabled]);

  if (!enabled) return null;
  return (
    <>
      <Box role="status" sx={SCREEN_READER_ONLY}>
        {shown?.title ?? ''}
      </Box>
      {shown && <VenueRequestCard look={shown.look} title={shown.title} requests={rows} pathname={pathname} onOpen={setOpened} />}
      {opened && <HostRequestSheet key={opened.pod_id} update={opened} onClose={() => setOpened(null)} />}
    </>
  );
}
