import { Avatar } from '@mui/material';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import { radii } from '@duncit/auth-tokens';

/**
 * A pod's 16:9 cover thumbnail. A pod with no still — or one whose image fails
 * to load — shows the event glyph on the soft fill instead. Native twin:
 * components/host-manage/PodThumb.
 */
export default function PodThumb({ src }: Readonly<{ src?: string }>) {
  return (
    <Avatar
      data-testid="pod-thumb"
      variant="rounded"
      src={src}
      alt=""
      sx={{
        width: 96,
        height: 54,
        flexShrink: 0,
        borderRadius: `${radii.xs}px`,
        '& img': { objectFit: 'contain' },
        bgcolor: 'action.hover',
        color: 'secondary.main',
      }}
    >
      <EventRoundedIcon />
    </Avatar>
  );
}
