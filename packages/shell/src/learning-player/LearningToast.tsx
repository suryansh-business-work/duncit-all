import { Box, Button, Typography } from '@mui/material';
import { overPicture } from './learningStyles';
import type { LearningToastMessage } from './useLearningToast';

interface Props {
  message: LearningToastMessage | null;
  onDismiss: () => void;
}

/** A short note over the picture. The region is always there, so a screen reader speaks each new note. */
export default function LearningToast({ message, onDismiss }: Readonly<Props>) {
  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{ position: 'absolute', insetInline: 0, bottom: (theme) => theme.spacing(10), display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}
    >
      {message && (
        <Box data-testid="learning-toast" sx={[overPicture, { display: 'flex', alignItems: 'center', gap: 1, pointerEvents: 'auto' }]}>
          <Typography variant="body2">{message.text}</Typography>
          {message.action && (
            <Button
              size="small"
              color="inherit"
              onClick={() => {
                message.action?.run();
                onDismiss();
              }}
            >
              {message.action.label}
            </Button>
          )}
        </Box>
      )}
    </Box>
  );
}
