import { Box, Drawer, MenuList, Typography } from '@mui/material';
import IosShareIcon from '@mui/icons-material/IosShare';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import ActionMenuItem from '../HostPodActionsItems/ActionMenuItem';
import PodLinkRows from '../HostPodActionsItems/PodLinkRows';
import type { HostPodMenuItemsProps } from '../HostPodActionsItems/types';
import { useHostPodActionsConfig } from '../HostPodActionsProvider';
import { hostPodActionList, type HostPodActionKey } from '../host-pod-action-list';
import ActionTile from './ActionTile';
import FoldGroup from './FoldGroup';

interface Props extends HostPodMenuItemsProps {
  open: boolean;
  onClose: () => void;
  podTitle: string;
  /** Already translated: the title of the fold holding the rarer actions. */
  moreLabel: string;
}

const TILES: readonly HostPodActionKey[] = ['scan', 'attendance', 'venue-chat', 'edit'];
const ROWS: readonly HostPodActionKey[] = ['challenges', 'slot-request', 'complete'];
const MORE: readonly HostPodActionKey[] = ['host-again', 'club-admin', 'request-change', 'cancel'];

/**
 * The same actions as the overflow menu, laid out for a phone: the everyday
 * four as tiles, then the rest, with the links and the rarer ones folded away.
 * Twin of the native PodActionsSheet.
 */
export default function HostPodActionsSheet({
  open,
  onClose,
  podTitle,
  moreLabel,
  ...props
}: Readonly<Props>) {
  const { labels, podMediaLabels } = useHostPodActionsConfig();
  const actions = hostPodActionList(props, labels);
  const pickFrom = (keys: readonly HostPodActionKey[]) =>
    keys.flatMap((key) => actions.filter((action) => action.key === key));
  const tiles = pickFrom(TILES);
  const more = pickFrom(MORE);
  // Said once under the tiles: why a greyed one cannot be pressed.
  const closedNotes = tiles.flatMap((action) =>
    action.disabled && action.note ? [action.note] : [],
  );
  // On the sheet every open action wears the brand colour; only Cancel is red.
  const row = (action: (typeof actions)[number]) => {
    const keep = action.disabled || action.danger;
    const tinted = keep ? action : { ...action, color: 'primary' as const };
    return (
      <ActionMenuItem key={action.key} action={tinted} podId={props.podId} pick={props.pick} />
    );
  };

  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      data-testid={`host-pod-actions-menu-${props.podId}`}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': podTitle,
          sx: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85vh' },
        },
      }}
    >
      <Box sx={{ width: '100%', maxWidth: 600, mx: 'auto', py: 2 }}>
        <Typography component="h2" variant="h6" noWrap sx={{ px: 2, mb: 1.5, fontWeight: 600 }}>
          {podTitle}
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, px: 2 }}>
          {tiles.map((action) => (
            <ActionTile key={action.key} action={action} podId={props.podId} pick={props.pick} />
          ))}
        </Box>
        {closedNotes.map((note) => (
          <Typography key={note} variant="body2" sx={{ px: 2, pt: 1, color: 'text.secondary' }}>
            {note}
          </Typography>
        ))}
        <MenuList sx={{ mx: 2, my: 1.5 }}>
          {pickFrom(ROWS).map(row)}
        </MenuList>
        {/* A pod the venue refused never sold a seat: no media, no ratings. */}
        {props.showAttendeeActions ? (
          <FoldGroup
            testId={`host-pod-actions-links-${props.podId}`}
            title={podMediaLabels.pageTitle}
            hint={labels.feedbackLink}
            icon={<IosShareIcon fontSize="small" color="primary" />}
          >
            <PodLinkRows {...props} />
          </FoldGroup>
        ) : null}
        <FoldGroup
          testId={`host-pod-actions-more-${props.podId}`}
          title={moreLabel}
          hint={more.map((action) => action.label).join(', ')}
          icon={<MoreHorizIcon fontSize="small" color="primary" />}
        >
          {more.map(row)}
        </FoldGroup>
      </Box>
    </Drawer>
  );
}
