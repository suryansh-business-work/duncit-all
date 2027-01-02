import { useContext } from 'react';
import { useNavigate } from 'react-router';
import { Stack, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { DuncitButton, DuncitRoundButton } from '@duncit/buttons';
import { BackButton } from '@duncit/ui';
import PodStatusChips from '../PodStatusChips';
import { PodDetailsAppearanceContext } from '../appearance';
import { useTranslation } from '../i18n/useTranslation';
import type { PodDetailsViewProps } from './types';

interface Props {
  /** The loaded pod — the title, the chips and both actions read from it. */
  pod: any;
  backTo: string;
  backLabel: string;
  actions: PodDetailsViewProps['actions'];
  editTo: PodDetailsViewProps['editTo'];
}

/**
 * Title, state and the actions, as a single block — the chips belong to the
 * heading, not to a separate band under it.
 */
export default function PodDetailsHeader({ pod, backTo, backLabel, actions, editTo }: Readonly<Props>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const member = useContext(PodDetailsAppearanceContext) === 'member';
  return (
    <Stack
      // A phone keeps the round pencil beside the title; the console's worded
      // button drops under it.
      direction={member ? 'row' : { xs: 'column', sm: 'row' }}
      spacing={2}
      sx={{
        alignItems: member ? 'flex-start' : { xs: 'stretch', sm: 'flex-start' },
        justifyContent: "space-between"
      }}>
      <Stack spacing={1.5} sx={{ minWidth: 0 }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{
            alignItems: { xs: 'flex-start', sm: 'center' },
            minWidth: 0
          }}>
          <BackButton onClick={() => navigate(backTo)}>{backLabel}</BackButton>
          <Typography variant="h5" component="h1" noWrap data-testid="pod-details-title" sx={{
            fontWeight: 900,
            maxWidth: '100%',
            // A phone has the width for the whole title once Back is above it.
            whiteSpace: { xs: 'normal', sm: 'nowrap' }
          }}>
            {pod.pod_title}
          </Typography>
        </Stack>
        <PodStatusChips pod={pod} />
      </Stack>
      {/* The portal's own action first (admin puts Revoke cancellation
          here), then Edit — editable at every stage, a cancelled pod
          included, so an admin can correct it (or re-route its venue
          slot) after the fact rather than rebuilding it. Edit is absent
          for a console with no editor behind it: a button that navigates
          nowhere reads as a broken page rather than as a permission the
          reader does not have. */}
      <Stack
        direction="row"
        spacing={1.5}
        useFlexGap
        sx={{ flexShrink: 0, flexWrap: 'wrap', alignItems: 'center' }}
      >
        {actions(pod)}
        {editTo && member && (
          <DuncitRoundButton
            tone="surface"
            aria-label={t('podDetailsPanel.podDetailsHeader.editPod')}
            onClick={() => navigate(editTo(pod.id))}
            data-testid="pod-details-edit"
          >
            <EditIcon />
          </DuncitRoundButton>
        )}
        {editTo && !member && (
          <DuncitButton
            variant="contained"
            startIcon={<EditIcon />}
            onClick={() => navigate(editTo(pod.id))}
            data-testid="pod-details-edit"
          >
            {t('podDetailsPanel.podDetailsHeader.editPod')}
          </DuncitButton>
        )}
      </Stack>
    </Stack>
  );
}
