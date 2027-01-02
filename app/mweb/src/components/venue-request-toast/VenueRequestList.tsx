import { Box, ButtonBase, List, ListItem, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { spacing } from '@duncit/auth-tokens';
import type { WaitingVenueRequest } from '@duncit/utils';

import { useDateFormat } from '../../utils/dateFormat';
import Countdown from './Countdown';
import type { ToastLook } from './look';
import { publishListHeight } from './toastRoom';

interface Props<Row extends WaitingVenueRequest> {
  id: string;
  look: ToastLook<Row>;
  requests: Row[];
  onOpen: (request: Row) => void;
}

/** Each waiting request with the venue it is for — one owner can have several venues. */
export default function VenueRequestList<Row extends WaitingVenueRequest>({ id, look, requests, onOpen }: Readonly<Props<Row>>) {
  const { formatDateTime } = useDateFormat();
  return (
    <List
      ref={publishListHeight}
      id={id}
      aria-label={look.listLabel}
      disablePadding
      sx={{ maxHeight: '40dvh', overflowY: 'auto', borderBottom: '1px solid', borderColor: 'divider' }}
    >
      {requests.map((request) => (
        <ListItem key={request.slot_id} disablePadding>
          <ButtonBase
            onClick={() => onOpen(request)}
            aria-label={look.openLabel(request)}
            aria-describedby={`venue-request-${request.slot_id}`}
            sx={{
              width: '100%',
              minHeight: 56,
              gap: `${spacing.sm}px`,
              px: `${spacing.md}px`,
              py: `${spacing.sm}px`,
              textAlign: 'left',
              '&:hover': { bgcolor: 'action.hover' },
              '&.Mui-focusVisible': { bgcolor: 'action.focus' },
            }}
          >
            <Box id={`venue-request-${request.slot_id}`} sx={{ flex: 1, minWidth: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: `${spacing.sm}px` }}>
                <Typography variant="subtitle2" noWrap sx={{ flex: 1 }}>
                  {request.venue_name}
                </Typography>
                {request.cancels_at !== null && <Countdown cancelsAt={request.cancels_at} />}
              </Box>
              <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
                {`${look.rowNote(request)} · ${formatDateTime(request.start_at)}`}
              </Typography>
            </Box>
            <ChevronRightIcon fontSize="small" />
          </ButtonBase>
        </ListItem>
      ))}
    </List>
  );
}
