import { Avatar } from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEventsOutlined';

interface Props {
  /** The badge artwork from the server. Empty when the badge has none. */
  src?: string | null;
  width: number;
  height?: number;
  /** Trophy colour, for a badge with no artwork. */
  color?: string;
  opacity?: number;
}

/** A badge's artwork exactly as the server sends it: whole, never cut to a circle.
 * A badge with no picture, or one that fails to load, shows the trophy. */
export default function BadgeArt({
  src,
  width,
  height = width,
  color = 'secondary.main',
  opacity = 1,
}: Readonly<Props>) {
  return (
    <Avatar
      variant={src ? 'square' : 'circular'}
      src={src || undefined}
      alt=""
      sx={{
        width,
        height: src ? height : width,
        bgcolor: src ? 'transparent' : 'action.hover',
        color,
        opacity,
        '& img': { objectFit: 'contain' },
      }}
    >
      <EmojiEventsIcon sx={{ fontSize: Math.round(width * 0.46) }} />
    </Avatar>
  );
}
