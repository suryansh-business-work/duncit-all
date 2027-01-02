import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Box, ButtonBase, Paper, Typography } from '@mui/material';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { radii, spacing } from '@duncit/auth-tokens';
import { floatingSurfaceSx } from '@duncit/ui/floating-bar';
import type { WaitingVenueRequest } from '@duncit/utils';

import Countdown from './Countdown';
import VenueRequestList from './VenueRequestList';
import type { ToastLook } from './look';
import { enterSx, hopSx, riseSx } from './motionSx';
import { setVenueToastRoom } from './toastRoom';

interface Props<Row extends WaitingVenueRequest> {
  look: ToastLook<Row>;
  title: string;
  /** The most urgent first: its countdown is the card's. */
  requests: Row[];
  /** A page change replays the icon's hop. */
  pathname: string;
  onOpen: (request: Row) => void;
}

/** Publishes the closed card's height, so pages and bars keep clear of it; the open list does not count. */
const publishRoom = (key: string) => (node: HTMLElement | null) => {
  // React hands a node on attach; with a cleanup returned it never calls again with null.
  const element = node as HTMLElement;
  const update = () => setVenueToastRoom(element.offsetHeight + spacing.sm, key);
  update();
  const observer = new ResizeObserver(update);
  observer.observe(element);
  return () => {
    observer.disconnect();
    setVenueToastRoom(0, key);
  };
};

/**
 * The card itself. There is no way to close it: it goes only once every request
 * is answered. One request opens straight away; several unfold into a list.
 */
export default function VenueRequestCard<Row extends WaitingVenueRequest>({ look, title, requests, pathname, onOpen }: Readonly<Props<Row>>) {
  const { Icon, testId, tone } = look;
  const measure = useMemo(() => publishRoom(testId), [testId]);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const many = requests.length > 1;
  const expanded = many && open;
  const [first] = requests;
  const venues = [...new Set(requests.map((request) => request.venue_name))].join(', ');

  const press = useCallback(() => {
    if (many) setOpen((value) => !value);
    else onOpen(first);
  }, [many, onOpen, first]);
  // Escape folds the list only; the card stays. Listened for on the card, which is a landmark and not a control.
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const card = cardRef.current as HTMLDivElement;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    card.addEventListener('keydown', onKeyDown);
    return () => card.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <Paper
      component="section"
      aria-label={look.region}
      data-testid={testId}
      elevation={0}
      ref={cardRef}
      sx={[floatingSurfaceSx, enterSx, { pointerEvents: 'auto', width: '100%', overflow: 'hidden', border: '2px solid', borderColor: `${tone}.main` }]}
    >
      {expanded && (
        <VenueRequestList
          id={listId}
          requests={requests}
          look={look}
          onOpen={(request) => {
            setOpen(false);
            onOpen(request);
          }}
        />
      )}
      <ButtonBase
        ref={measure}
        onClick={press}
        aria-expanded={many ? expanded : undefined}
        aria-controls={expanded ? listId : undefined}
        sx={{ width: '100%', minHeight: 64, gap: `${spacing.md}px`, p: `${spacing.md}px`, textAlign: 'left', '&.Mui-focusVisible': { bgcolor: 'action.focus' } }}
      >
        <Box
          key={`${pathname}:${requests.length}`}
          aria-hidden
          sx={[{ position: 'relative', width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: `${radii.pill}px`, bgcolor: `${tone}.main`, color: `${tone}.contrastText` }, hopSx]}
        >
          <Icon fontSize="small" />
        </Box>
        <Box key={requests.length} sx={[{ flex: 1, minWidth: 0 }, riseSx]}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: `${spacing.sm}px` }}>
            <Typography variant="subtitle2" sx={{ flex: 1 }}>
              {title}
            </Typography>
            {first.cancels_at !== null && <Countdown cancelsAt={first.cancels_at} />}
          </Box>
          <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
            {many ? venues : `${first.venue_name} · ${first.pod_title}`}
          </Typography>
          <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
            {look.caption}
          </Typography>
          <Typography variant="body2" sx={{ color: 'primary.main', fontWeight: 700, display: 'flex', alignItems: 'center' }}>
            {look.action}
            {expanded ? <ExpandLessIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
          </Typography>
        </Box>
      </ButtonBase>
    </Paper>
  );
}
