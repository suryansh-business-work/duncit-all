import { Avatar } from '@mui/material';
import EventIcon from '@mui/icons-material/Event';
import { radii } from '@duncit/auth-tokens';

const SIZE = 56;

/** A pod row's cover: its photo, or the event glyph when it has none.
 * Native twin: components/PodThumb. */
export default function PodThumb({ url, testId }: Readonly<{ url?: string | null; testId?: string }>) {
  return (
    <Avatar
      data-testid={testId}
      variant="rounded"
      src={url ?? undefined}
      alt=""
      sx={{ width: SIZE, height: SIZE, borderRadius: `${radii.xs}px`, bgcolor: 'action.hover', color: 'text.secondary' }}
    >
      <EventIcon fontSize="small" />
    </Avatar>
  );
}
