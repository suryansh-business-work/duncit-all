import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitRoundButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  title: string;
  /** Renders the 40px round back button before the title (inner pages). */
  onBack?: () => void;
  /** Sits right after the title's words (an ⓘ about the page). */
  titleAfter?: ReactNode;
  /** Optional right-hand slot (a chip or a round action). */
  right?: ReactNode;
  /** The page's own id; `-back` and `-title` hang off it, as on native StackScreen. */
  testId?: string;
  /** A plain back arrow with the title in the middle, as on your profile. */
  centred?: boolean;
}

const BACK_SX = {
  width: 40,
  height: 40,
  minWidth: 40,
  minHeight: 40,
  bgcolor: 'background.paper',
  color: 'text.primary',
  border: '1px solid var(--duncit-card-border)',
} as const;

const PLAIN_BACK_SX = {
  ...BACK_SX,
  width: 44,
  height: 44,
  minWidth: 44,
  minHeight: 44,
  bgcolor: 'transparent',
  border: 0,
} as const;

/**
 * A page's title row: a 20/600 page title, or — on an inner page — a round
 * back button with a 17/600 title, the same bar the native StackScreen draws.
 * No subtitles under it.
 */
export default function PageHeader({ title, onBack, titleAfter, right, testId = 'page-header', centred = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const fontSize = onBack ? '1.0625rem' : '1.25rem';
  return (
    <Stack data-testid={testId} direction="row" spacing={1.5} sx={{ alignItems: 'center', minHeight: 44 }}>
      {onBack ? (
        <DuncitRoundButton data-testid={`${testId}-back`} aria-label={t('mweb.common.goBack')} onClick={onBack} sx={centred ? PLAIN_BACK_SX : BACK_SX}>
          <ArrowBackIcon />
        </DuncitRoundButton>
      ) : null}
      <Typography data-testid={`${testId}-title`} component="h1" noWrap sx={{ flex: titleAfter ? '0 1 auto' : 1, minWidth: 0, fontSize, fontWeight: 600, textAlign: centred ? 'center' : 'left' }}>
        {title}
      </Typography>
      {titleAfter ? <Box sx={{ flex: 1, display: 'flex' }}>{titleAfter}</Box> : null}
      {right}
      {/* As wide as the back button, so the title sits in the true middle. */}
      {centred && !right ? <Box aria-hidden sx={{ width: PLAIN_BACK_SX.width, flexShrink: 0 }} /> : null}
    </Stack>
  );
}
