import { Stack, Typography } from '@mui/material';
import ChatBubbleOutlinedIcon from '@mui/icons-material/ChatBubbleOutlined';

interface Props {
  count: number;
  /** The count in words ("3 comments"): what a screen reader reads in place of the icon and the number. */
  label: string;
}

/** A comment icon with a count, read out as one sentence. */
export default function CommentCountBadge({ count, label }: Readonly<Props>) {
  return (
    <Stack direction="row" spacing={0.5} role="img" aria-label={label} sx={{ alignItems: 'center', color: 'text.secondary' }} data-testid="comment-count">
      <ChatBubbleOutlinedIcon fontSize="small" aria-hidden />
      <Typography variant="body2" component="span" aria-hidden>
        {count}
      </Typography>
    </Stack>
  );
}
