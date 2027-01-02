import { useState, type ReactNode } from 'react';
import { Box, ButtonBase, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '../../i18n/useTranslation';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import ReportContentDialog from '../../components/content-report/ReportContentDialog';
import { useProfileBlock, type BlockableProfile } from './useProfileBlock';

const ID = 'public-profile-actions';

interface Props {
  profile: BlockableProfile;
  /** Re-read the profile after a block or unblock. */
  onChanged: () => unknown;
}

interface RowProps {
  testId: string;
  icon: ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}

function OptionRow({ testId, icon, label, danger = false, onClick }: Readonly<RowProps>) {
  return (
    <ButtonBase
      data-testid={testId}
      onClick={onClick}
      sx={{ width: '100%', minHeight: 56, gap: 1.5, px: 0.5, textAlign: 'left', color: danger ? 'error.main' : 'text.primary' }}
    >
      <Box aria-hidden sx={{ display: 'flex' }}>
        {icon}
      </Box>
      <Typography sx={{ flex: 1, fontSize: '0.9375rem', fontWeight: 600 }}>{label}</Typography>
      <ChevronRightRoundedIcon aria-hidden sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}

/**
 * The 3-dot menu beside the Profile title on somebody else's profile: a
 * "Profile options" sheet with Block (or Unblock) and Report. Native twin:
 * ProfileActionsMenu (rule 27).
 *
 * While a block is going through, the trigger turns into a spinner and stays
 * disabled, so a second tap cannot race the first.
 */
export default function ProfileActionsMenu({ profile, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const block = useProfileBlock(profile, onChanged);

  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <>
      <DuncitIconButton
        data-testid={`${ID}-trigger`}
        aria-label={block.busy ? t(block.copy.busy) : t('contentReport.profileMenuLabel')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-busy={block.busy}
        disabled={block.busy}
        onClick={() => setOpen(true)}
        sx={{ width: 40, height: 40, minHeight: 40, bgcolor: 'background.paper', color: 'text.primary' }}
      >
        {block.busy ? (
          <CircularProgress data-testid={`${ID}-busy`} size={18} color="inherit" />
        ) : (
          <MoreVertIcon fontSize="small" />
        )}
      </DuncitIconButton>
      <ResponsiveDialog testId={ID} open={open} onClose={() => setOpen(false)} maxWidth="xs" title={t('contentReport.profileMenuLabel')}>
        <Stack divider={<Divider />}>
          <OptionRow
            testId={`${ID}-block`}
            label={t(block.copy.menu)}
            danger={block.action === 'BLOCK'}
            icon={block.action === 'BLOCK' ? <BlockIcon fontSize="small" /> : <CheckCircleOutlineIcon fontSize="small" />}
            onClick={run(() => fireAndForget(block.toggle(), logs.mWeb, 'ProfileActionsMenu', 'toggle'))}
          />
          <OptionRow
            testId={`${ID}-report`}
            label={t('contentReport.reportProfile')}
            icon={<FlagOutlinedIcon fontSize="small" />}
            onClick={run(() => setReporting(profile.user_id))}
          />
        </Stack>
      </ResponsiveDialog>
      <ReportContentDialog kind="PROFILE" targetId={reporting} onClose={() => setReporting(null)} />
    </>
  );
}
