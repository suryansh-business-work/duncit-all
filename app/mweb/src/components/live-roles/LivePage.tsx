import { useId, type ReactNode } from 'react';
import { Box, ButtonBase, Dialog, Slide, Typography, type SlideProps } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import { spacing, typography } from '@duncit/auth-tokens';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import { liveText, TOUCH_TARGET } from './liveStyles';

interface Props {
  title: string;
  subtitle: string;
  /** The word on the way back: the list from a pod, Home from everything else. */
  backLabel: string;
  onBack: () => void;
  children: ReactNode;
}

/** The page comes up from the foot of the screen, as the app's does. */
function SlideUp(props: Readonly<SlideProps>) {
  return <Slide {...props} direction="up" />;
}

/** A live role's own screen: the way back, a large heading, then its cards. */
export default function LivePage({ title, subtitle, backLabel, onBack, children }: Readonly<Props>) {
  const titleId = useId();
  return (
    <Dialog
      open
      fullScreen
      onClose={onBack}
      aria-labelledby={titleId}
      slots={{ transition: SlideUp }}
      slotProps={{ paper: { sx: { bgcolor: 'background.default' } } }}
    >
      <Box
        data-testid="live-page"
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: `${spacing.md}px`,
          width: '100%',
          maxWidth: APP_SHELL_MAX_WIDTH,
          mx: 'auto',
          p: `${spacing.lg}px`,
          px: `${spacing.screen}px`,
          pt: `calc(${spacing.lg}px + env(safe-area-inset-top))`,
        }}
      >
        <ButtonBase
          data-testid="live-back"
          aria-label={backLabel}
          onClick={onBack}
          sx={{ alignSelf: 'flex-start', gap: `${spacing.xs}px`, minHeight: TOUCH_TARGET, color: 'primary.main' }}
        >
          <ChevronLeftIcon aria-hidden sx={{ fontSize: 20 }} />
          <Typography component="span" sx={liveText(typography.size.body, typography.weight.bold, 'inherit')}>
            {backLabel}
          </Typography>
        </ButtonBase>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: `${spacing.xs}px` }}>
          <Typography
            component="h1"
            id={titleId}
            sx={liveText(typography.size.title, typography.weight.extrabold)}
          >
            {title}
          </Typography>
          <Typography sx={liveText(typography.size.hint, typography.weight.regular, 'text.secondary')}>{subtitle}</Typography>
        </Box>
        {children}
      </Box>
    </Dialog>
  );
}
