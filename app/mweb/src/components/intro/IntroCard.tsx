import { Box, ButtonBase, Link, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  title: string;
  body: string;
  index: number;
  count: number;
  onSelect: (index: number) => void;
  onStart: () => void;
  onLogin: () => void;
}

/** The words of the slide in view, its place in the set and the two ways on. */
export default function IntroCard({ title, body, index, count, onSelect, onStart, onLogin }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack data-testid="intro-card" spacing={1.5} sx={{ m: 2, p: 2.5, borderRadius: `${radii.xl}px`, bgcolor: 'background.paper', textAlign: 'center' }}>
      <Box aria-live="polite">
        <Typography variant="h5" component="h1" sx={{ fontWeight: 800, mb: 1 }}>
          {title}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {body}
        </Typography>
      </Box>
      <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'center' }}>
        {Array.from({ length: count }, (_, dot) => (
          <ButtonBase
            key={dot}
            data-testid={`intro-dot-${dot}`}
            aria-label={t('mweb.intro.slideOf', { vars: { current: dot + 1, total: count } })}
            aria-current={dot === index ? 'step' : undefined}
            onClick={() => onSelect(dot)}
            sx={{ minWidth: 24, minHeight: 24, px: 0.5 }}
          >
            <Box sx={{ width: dot === index ? 24 : 8, height: 8, borderRadius: `${radii.pill}px`, bgcolor: dot === index ? 'primary.main' : 'action.disabled' }} />
          </ButtonBase>
        ))}
      </Stack>
      <DuncitButton data-testid="intro-start" variant="contained" size="large" fullWidth onClick={onStart}>
        {t('mweb.intro.getStarted')}
      </DuncitButton>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('mweb.intro.alreadyMember')}{' '}
        <Link component="button" type="button" data-testid="intro-login" onClick={onLogin} sx={{ fontWeight: 700, minHeight: 32, verticalAlign: 'baseline' }}>
          {t('mweb.intro.logIn')}
        </Link>
      </Typography>
    </Stack>
  );
}
