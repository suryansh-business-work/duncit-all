import { useState, type ReactNode } from 'react';
import { Alert, Stack, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import ContactPhoneOutlinedIcon from '@mui/icons-material/ContactPhoneOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';
import { useTranslation } from '@duncit/app-settings';
import type { GigJob, GigViewerAction } from '@duncit/utils';
import { useGigSurface } from '../GigSurfaceProvider';
import GigOwnerActions from './GigOwnerActions';
import InterestDialog from './InterestDialog';

const MAIN = { borderRadius: 999, minHeight: 48, flex: 1 } as const;

interface Props {
  job: GigJob;
  action: GigViewerAction;
  /** Null when there is no contact left to ask for. */
  onReveal: (() => void) | null;
  revealing: boolean;
  revealFailed: boolean;
}

/**
 * What this viewer can do on this gig, held at the bottom of the screen: manage
 * it, show interest, join as a freelancer first, view the poster's contact, or
 * read that it is closed. Which one is the shared rule `gigViewerAction`.
 */
export default function GigDetailDock({ job, action, onReveal, revealing, revealFailed }: Readonly<Props>) {
  const { t } = useTranslation();
  const { openFreelancerProfile } = useGigSurface();
  const [interestOpen, setInterestOpen] = useState(false);

  const view = onReveal && (
    <DuncitButton
      startIcon={<ContactPhoneOutlinedIcon />}
      loading={revealing}
      disabled={revealing}
      onClick={onReveal}
      data-testid="gig-contact-view"
      sx={{ ...MAIN, bgcolor: 'action.hover', color: 'text.primary' }}
    >
      {t('gigJobs.contact.view')}
    </DuncitButton>
  );

  let note: string | null = onReveal ? t('gigJobs.contact.hidden') : null;
  let main: ReactNode = null;
  if (action === 'MANAGE') main = <GigOwnerActions job={job} />;
  if (action === 'CLOSED') note = t('gigJobs.detail.closed');
  if (action === 'JOIN_AS_FREELANCER') {
    note = t('gigJobs.interest.joinBody');
    main = (
      <DuncitButton variant="contained" onClick={openFreelancerProfile} sx={MAIN}>
        {t('gigJobs.interest.joinCta')}
      </DuncitButton>
    );
  }
  if (action === 'INTEREST') {
    note = t('gigJobs.detail.interestNote');
    main = (
      <DuncitButton
        variant="contained"
        startIcon={<HandshakeOutlinedIcon />}
        onClick={() => setInterestOpen(true)}
        data-testid="gig-interest-open"
        sx={MAIN}
      >
        {t('gigJobs.interest.cta')}
      </DuncitButton>
    );
  }
  // Their contact is already on the page: nothing left to do here.
  if (!note && !main && !view) return null;

  return (
    <Stack
      spacing={1}
      data-testid="gig-dock"
      sx={[floatingSurfaceSx, {
        position: 'sticky',
        bottom: FLOATING_BAR_BOTTOM,
        zIndex: 5,
        p: `${spacing.md}px`,
        transform: 'translateY(var(--duncit-bottom-nav-shift, 0px))',
        transition: (theme: Theme) => theme.transitions.create('transform', { duration: theme.transitions.duration.short }),
      }]}
    >
      {note && (
        <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
          {note}
        </Typography>
      )}
      {revealFailed && (
        <Alert severity="error" role="alert">
          {t('gigJobs.contact.viewFailed')}
        </Alert>
      )}
      {(view || main) && (
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', flexWrap: 'wrap', rowGap: 1 }}>
          {view}
          {main}
        </Stack>
      )}
      {action === 'INTEREST' && <InterestDialog job={job} open={interestOpen} onClose={() => setInterestOpen(false)} />}
    </Stack>
  );
}
