import type { ReactNode } from 'react';
import { useInRouterContext, useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { DuncitRoundButton } from '@duncit/buttons';
import { HelpTip } from '@duncit/ui';
import { STUDIO_OPTIONS_ENTRY } from '@duncit/utils';
import { useStudioMode } from '../StudioModeContext';
import { useTranslation } from '../i18n/useTranslation';
import { ROUND_HEADER_BUTTON_SX } from '../pages/pod-pending-page/PageBackHeader';

interface Props {
  /** The glyph inside the round mark — shown only on a page without a back button. */
  icon?: ReactNode;
  title: string;
  /** Optional trailing control (a "New venue" button, say). */
  action?: ReactNode;
  /** Every Studio inner page has a back button (on by default). */
  back?: boolean;
  /** What the page is for, behind an ⓘ beside the title (`studioMenu.info.*`). */
  info?: string;
  /** Where Back goes when there is no step to go back to; the studio's All options page by default. */
  backTo?: string;
}

/** The round back button: one step back, or — when the page was opened directly
 * (a link, a notification) and there is no step — `backTo`, else the studio's
 * All options page. */
function StudioBackButton({ backTo }: Readonly<{ backTo?: string }>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { mode } = useStudioMode();
  const goBack = () => {
    const idx = (globalThis.history?.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) {
      navigate(-1);
      return;
    }
    navigate(backTo ?? (mode === 'USER' ? '/menu' : STUDIO_OPTIONS_ENTRY[mode].path));
  };
  return (
    <DuncitRoundButton data-testid="studio-page-header-back" aria-label={t('studioMenu.back')} onClick={goBack} sx={ROUND_HEADER_BUTTON_SX}>
      <ArrowBackRoundedIcon />
    </DuncitRoundButton>
  );
}

/**
 * The partner-studio page header: a back button and the page title (the
 * option's menu label), with an optional action. Every Studio page opens with
 * this one strip, so they cannot drift (rule 40); native draws the same back
 * bar with StackScreen.
 */
export default function StudioPageHeader({ icon, title, action, back = true, info, backTo }: Readonly<Props>) {
  const { t } = useTranslation();
  const inRouter = useInRouterContext();
  const showBack = back && inRouter;
  return (
    <Stack data-testid="studio-page-header" direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
      {showBack ? <StudioBackButton backTo={backTo} /> : null}
      {!showBack && icon ? (
        <Box
          sx={{
            width: 40,
            height: 40,
            flexShrink: 0,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            color: 'secondary.main',
            bgcolor: 'background.paper',
            border: '1px solid var(--duncit-card-border)',
            boxShadow: 'var(--duncit-card-shadow)',
          }}
        >
          {icon}
        </Box>
      ) : null}
      <Typography
        data-testid="studio-page-header-title"
        variant="h5"
        component="h1"
        noWrap
        sx={{ flex: info ? '0 1 auto' : 1, minWidth: 0, fontSize: '1.25rem', fontWeight: 600, lineHeight: 1.2 }}
      >
        {title}
      </Typography>
      {info ? (
        <Box data-testid="studio-page-header-info" sx={{ flex: 1, minWidth: 0 }}>
          <HelpTip title={info} label={t('studioMenu.infoButton', { vars: { label: title } })} />
        </Box>
      ) : null}
      {action}
    </Stack>
  );
}
